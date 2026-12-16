import type { MediaItem } from '@shared/types';
import { detectTikTokPageContext, mergeMediaItems } from '@shared/utils';
import { parseGraphQLResponseText, unescapeFacebookUrl } from './parser';

const MAX_WALK_DEPTH = 45;
const MAX_WALK_NODES = 180_000;

export interface TtExtractOptions {
  pageUrl: string;
  pageKey?: string;
  pageName?: string;
  discoveredAt?: number;
}

interface TtWalkContext {
  authorName?: string;
  authorUniqueId?: string;
  usersMap?: Record<string, Record<string, unknown>>;
}

interface TtVideoStream {
  url: string;
  urls: string[];
  width: number;
  height: number;
  bitrate: number;
  isHevc: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+/i.test(url);
}

export function isTikTokWebPageUrl(url: string): boolean {
  return /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/(?:@[^/]+\/(?:video|photo)\/|v\/|t\/)/i.test(
    url.trim(),
  );
}

function cleanUrl(raw: unknown): string | undefined {
  const unescaped = unescapeFacebookUrl(raw);
  if (!isHttpUrl(unescaped) || isTikTokWebPageUrl(unescaped)) {
    return undefined;
  }
  return unescaped;
}

function deduplicateUrls(urls: string[], exclude?: Set<string>): string[] {
  const seen = new Set<string>(exclude);
  const result: string[] = [];
  for (const url of urls) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    result.push(url);
  }
  return result;
}

function nonEmptyString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parsePositiveNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw.trim());
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}

function normalizeTimestampMs(raw: unknown): number | undefined {
  const num = parsePositiveNumber(raw);
  if (!num) return undefined;
  return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
}

export function isTikTokHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'tiktok.com' ||
    lower.endsWith('.tiktok.com') ||
    lower === 'vm.tiktok.com' ||
    lower === 'vt.tiktok.com'
  );
}

function extractTikTokId(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) {
      return trimmed;
    }
  } else if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return String(Math.trunc(raw));
  }
  return undefined;
}

function extractUrlsFromField(raw: unknown): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();

  const push = (val: unknown) => {
    const cleaned = cleanUrl(val);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      urls.push(cleaned);
    }
  };

  if (typeof raw === 'string') {
    push(raw);
  } else if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string') {
        push(entry);
      } else if (isPlainRecord(entry)) {
        push(entry.url ?? entry.Url ?? entry.src);
      }
    }
  } else if (isPlainRecord(raw)) {
    for (const listKey of ['UrlList', 'urlList', 'url_list']) {
      if (Array.isArray(raw[listKey])) {
        for (const entry of raw[listKey] as unknown[]) {
          if (typeof entry === 'string') {
            push(entry);
          } else if (isPlainRecord(entry)) {
            push(entry.url ?? entry.Url ?? entry.src);
          }
        }
      }
    }
    push(raw.url ?? raw.Url ?? raw.src);
  }

  return urls;
}

function extractUrlFromField(raw: unknown): string | undefined {
  return extractUrlsFromField(raw)[0];
}

function isHevcCodec(
  codecRaw: unknown,
  gearRaw: unknown,
  isBytevc1Raw?: unknown,
): boolean {
  if (isBytevc1Raw === 1 || isBytevc1Raw === true || isBytevc1Raw === '1') {
    return true;
  }
  const codec = typeof codecRaw === 'string' ? codecRaw.toLowerCase() : '';
  const gear = typeof gearRaw === 'string' ? gearRaw.toLowerCase() : '';
  return (
    codec.includes('bytevc') ||
    codec.includes('hevc') ||
    codec.includes('h265') ||
    codec.includes('h.265') ||
    gear.includes('bytevc') ||
    gear.includes('hevc') ||
    gear.includes('h265')
  );
}

function compareStreamsDesc(a: TtVideoStream, b: TtVideoStream): number {
  const areaDiff = b.width * b.height - a.width * a.height;
  if (areaDiff !== 0) return areaDiff;
  return b.bitrate - a.bitrate;
}

function extractVideoStreams(video: Record<string, unknown>): {
  h264Streams: TtVideoStream[];
  hevcStreams: TtVideoStream[];
} {
  const h264Streams: TtVideoStream[] = [];
  const hevcStreams: TtVideoStream[] = [];
  const seenUrls = new Set<string>();

  const defaultWidth = Math.round(parsePositiveNumber(video.width) ?? 0);
  const defaultHeight = Math.round(parsePositiveNumber(video.height) ?? 0);

  const rawList = Array.isArray(video.bitrateInfo)
    ? video.bitrateInfo
    : Array.isArray(video.bit_rate)
      ? video.bit_rate
      : [];

  for (const entry of rawList) {
    if (!isPlainRecord(entry)) continue;
    const playAddr = isPlainRecord(entry.PlayAddr)
      ? entry.PlayAddr
      : isPlainRecord(entry.playAddr)
        ? entry.playAddr
        : isPlainRecord(entry.play_addr)
          ? entry.play_addr
          : undefined;

    const urls = deduplicateUrls([
      ...extractUrlsFromField(playAddr),
      ...extractUrlsFromField(entry.url ?? entry.Url),
    ]);
    const url = urls[0];
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);

    const width = Math.round(
      parsePositiveNumber(
        playAddr?.Width ?? playAddr?.width ?? entry.width ?? defaultWidth,
      ) ?? 0,
    );
    const height = Math.round(
      parsePositiveNumber(
        playAddr?.Height ?? playAddr?.height ?? entry.height ?? defaultHeight,
      ) ?? 0,
    );
    const bitrate = Math.round(
      parsePositiveNumber(entry.Bitrate ?? entry.bitrate ?? entry.bit_rate) ?? 0,
    );
    const hevc = isHevcCodec(
      entry.CodecType ?? entry.codecType ?? entry.codec_type,
      entry.GearName ?? entry.gearName ?? entry.gear_name,
      entry.is_bytevc1,
    );

    const stream: TtVideoStream = {
      url,
      urls,
      width,
      height,
      bitrate,
      isHevc: hevc,
    };

    if (hevc) {
      hevcStreams.push(stream);
    } else {
      h264Streams.push(stream);
    }
  }

  h264Streams.sort(compareStreamsDesc);
  hevcStreams.sort(compareStreamsDesc);

  return { h264Streams, hevcStreams };
}

function extractSlideImageCandidates(slide: Record<string, unknown>): {
  url: string;
  fallbackUrls: string[];
} | undefined {
  const urlCandidates: Array<{ url: string; pixels: number }> = [];
  const seen = new Set<string>();

  const addList = (raw: unknown) => {
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (typeof entry === 'string') {
          const url = cleanUrl(entry);
          if (url && !seen.has(url)) {
            seen.add(url);
            urlCandidates.push({ url, pixels: 0 });
          }
        } else if (isPlainRecord(entry)) {
          const url = cleanUrl(entry.url ?? entry.Url ?? entry.src);
          if (url && !seen.has(url)) {
            seen.add(url);
            const w = parsePositiveNumber(entry.width ?? entry.Width) ?? 0;
            const h = parsePositiveNumber(entry.height ?? entry.Height) ?? 0;
            urlCandidates.push({ url, pixels: w * h });
          }
        }
      }
    } else if (isPlainRecord(raw)) {
      for (const key of ['urlList', 'UrlList', 'url_list']) {
        if (Array.isArray(raw[key])) {
          addList(raw[key]);
        }
      }
      const single = cleanUrl(raw.url ?? raw.Url ?? raw.src);
      if (single && !seen.has(single)) {
        seen.add(single);
        const w = parsePositiveNumber(raw.width ?? raw.Width) ?? 0;
        const h = parsePositiveNumber(raw.height ?? raw.Height) ?? 0;
        urlCandidates.push({ url: single, pixels: w * h });
      }
    } else if (typeof raw === 'string') {
      const single = cleanUrl(raw);
      if (single && !seen.has(single)) {
        seen.add(single);
        urlCandidates.push({ url: single, pixels: 0 });
      }
    }
  };

  addList(slide.imageURL);
  addList(slide.imageUrl);
  addList(slide.display_image);
  addList(slide.urlList ?? slide.url_list);
  addList(slide.url);

  if (urlCandidates.length === 0) return undefined;

  urlCandidates.sort((a, b) => b.pixels - a.pixels);

  // If candidates have equal pixel metadata (e.g. 0), prefer browser-friendly formats over .heic
  const maxPixels = urlCandidates[0].pixels;
  const topTier = urlCandidates.filter((c) => c.pixels === maxPixels);
  const nonHeic = topTier.find((c) => !/\.heic(?:$|\?)/i.test(c.url));
  const primary = (nonHeic ?? topTier[0]).url;

  const fallbackCandidates = urlCandidates
    .filter((c) => c.url !== primary)
    .sort((a, b) => {
      const pixelDiff = b.pixels - a.pixels;
      if (pixelDiff !== 0) return pixelDiff;
      const aHeic = /\.heic(?:$|\?)/i.test(a.url) ? 1 : 0;
      const bHeic = /\.heic(?:$|\?)/i.test(b.url) ? 1 : 0;
      return aHeic - bHeic;
    })
    .map((c) => c.url);

  return {
    url: primary,
    fallbackUrls: deduplicateUrls(fallbackCandidates, new Set([primary])),
  };
}

export function pickBestSlideImageUrl(slide: Record<string, unknown>): string | undefined {
  return extractSlideImageCandidates(slide)?.url;
}

function resolveAuthorInfo(
  obj: Record<string, unknown>,
  ctx: TtWalkContext,
): { authorName?: string; authorUniqueId?: string } {
  if (isPlainRecord(obj.author)) {
    const uniqueId =
      nonEmptyString(obj.author.uniqueId) ?? nonEmptyString(obj.author.unique_id);
    const nickname = nonEmptyString(obj.author.nickname);
    return {
      authorUniqueId: uniqueId ?? ctx.authorUniqueId,
      authorName: uniqueId ?? nickname ?? ctx.authorName,
    };
  }

  if (typeof obj.author === 'string' && obj.author.trim()) {
    const key = obj.author.trim();
    const userRecord = ctx.usersMap?.[key];
    if (userRecord) {
      const uniqueId =
        nonEmptyString(userRecord.uniqueId) ??
        nonEmptyString(userRecord.unique_id) ??
        key;
      const nickname = nonEmptyString(userRecord.nickname);
      return {
        authorUniqueId: uniqueId,
        authorName: uniqueId ?? nickname,
      };
    }
    return {
      authorUniqueId: key,
      authorName: key,
    };
  }

  const authorUniqueId =
    nonEmptyString(obj.authorUniqueId) ?? ctx.authorUniqueId;
  const authorName = authorUniqueId ?? ctx.authorName;
  return { authorName, authorUniqueId };
}

function buildTikTokPermalink(
  awemeId: string,
  kind: 'video' | 'photo',
  authorUniqueId?: string,
): string {
  if (authorUniqueId) {
    return `https://www.tiktok.com/@${authorUniqueId}/${kind}/${awemeId}`;
  }
  return `https://www.tiktok.com/${kind}/${awemeId}`;
}

function isTikTokMediaItemNode(obj: Record<string, unknown>): boolean {
  const id = extractTikTokId(obj.id ?? obj.aweme_id ?? obj.awemeId);
  if (!id) return false;
  if (isPlainRecord(obj.video)) return true;
  if (
    isPlainRecord(obj.imagePost) &&
    Array.isArray(obj.imagePost.images) &&
    obj.imagePost.images.length > 0
  ) {
    return true;
  }
  if (
    isPlainRecord(obj.image_post_info) &&
    Array.isArray(obj.image_post_info.images) &&
    obj.image_post_info.images.length > 0
  ) {
    return true;
  }
  return false;
}

function extractItemsFromAwemeNode(
  obj: Record<string, unknown>,
  ctx: TtWalkContext,
  pageKey: string,
  pageName: string,
  discoveredAt: number,
): MediaItem[] {
  const awemeId = extractTikTokId(obj.id ?? obj.aweme_id ?? obj.awemeId);
  if (!awemeId) return [];

  const { authorName, authorUniqueId } = resolveAuthorInfo(obj, ctx);
  const createdAt = normalizeTimestampMs(obj.createTime ?? obj.create_time);
  const caption = nonEmptyString(obj.desc);

  const musicObj = isPlainRecord(obj.music) ? obj.music : undefined;
  const musicTitle = nonEmptyString(musicObj?.title);
  const musicAuthor = nonEmptyString(musicObj?.authorName ?? musicObj?.author);
  const musicPlayUrls = deduplicateUrls([
    ...extractUrlsFromField(musicObj?.playUrl),
    ...extractUrlsFromField(musicObj?.play_url),
  ]);
  const musicPlayUrl = musicPlayUrls[0];
  const musicFallbackUrls = musicPlayUrls.slice(1);
  const musicCover =
    extractUrlFromField(musicObj?.coverLarge ?? musicObj?.cover_large) ??
    extractUrlFromField(musicObj?.coverMedium ?? musicObj?.cover_medium);

  const videoObj = isPlainRecord(obj.video) ? obj.video : undefined;
  const videoCover = videoObj
    ? extractUrlFromField(videoObj.cover) ??
      extractUrlFromField(videoObj.originCover ?? videoObj.origin_cover) ??
      extractUrlFromField(videoObj.dynamicCover ?? videoObj.dynamic_cover)
    : undefined;

  const imagePostObj = isPlainRecord(obj.imagePost)
    ? obj.imagePost
    : isPlainRecord(obj.image_post_info)
      ? obj.image_post_info
      : undefined;
  const imageSlides = Array.isArray(imagePostObj?.images)
    ? imagePostObj.images
    : null;

  const results: MediaItem[] = [];
  let postPermalink: string | undefined;

  if (imageSlides && imageSlides.length > 0) {
    postPermalink = buildTikTokPermalink(awemeId, 'photo', authorUniqueId);

    imageSlides.forEach((rawSlide, idx) => {
      if (!isPlainRecord(rawSlide)) return;
      const slideUrls = extractSlideImageCandidates(rawSlide);
      if (!slideUrls) return;
      const { url: slideUrl, fallbackUrls: slideFallbackUrls } = slideUrls;

      const width = parsePositiveNumber(
        rawSlide.imageWidth ??
          rawSlide.image_width ??
          (isPlainRecord(rawSlide.imageURL) ? rawSlide.imageURL.width : undefined) ??
          (isPlainRecord(rawSlide.display_image)
            ? rawSlide.display_image.width
            : undefined),
      );
      const height = parsePositiveNumber(
        rawSlide.imageHeight ??
          rawSlide.image_height ??
          (isPlainRecord(rawSlide.imageURL) ? rawSlide.imageURL.height : undefined) ??
          (isPlainRecord(rawSlide.display_image)
            ? rawSlide.display_image.height
            : undefined),
      );

      results.push({
        id: `${awemeId}_s${idx + 1}`,
        platform: 'tiktok',
        type: 'photo',
        pageKey,
        pageName,
        url: slideUrl,
        ...(slideFallbackUrls.length > 0 ? { fallbackUrls: slideFallbackUrls } : {}),
        hdUrl: slideUrl,
        thumbnailUrl: slideUrl,
        width: width ? Math.round(width) : undefined,
        height: height ? Math.round(height) : undefined,
        createdAt,
        discoveredAt,
        permalink: postPermalink,
        shortcode: awemeId,
        slideIndex: idx + 1,
        caption,
        authorName,
        musicTitle,
        musicAuthor,
        source: 'network',
      });
    });
  } else if (videoObj) {
    postPermalink = buildTikTokPermalink(awemeId, 'video', authorUniqueId);

    const { h264Streams, hevcStreams } = extractVideoStreams(videoObj);
    const bestH264 = h264Streams[0];
    const lowestH264 =
      h264Streams.length > 1 ? h264Streams[h264Streams.length - 1] : undefined;
    const bestHevc = hevcStreams[0];

    const directVideoUrls = deduplicateUrls([
      ...extractUrlsFromField(videoObj.playAddr),
      ...extractUrlsFromField(videoObj.PlayApi),
      ...extractUrlsFromField(videoObj.downloadAddr),
      ...extractUrlsFromField(videoObj.play_addr),
      ...extractUrlsFromField(videoObj.download_addr),
    ]);

    const fallbackH264Url = !bestH264 ? directVideoUrls[0] : undefined;
    const hdUrl = bestH264?.url ?? fallbackH264Url ?? bestHevc?.url;
    if (hdUrl) {
      const sdUrl =
        lowestH264 && lowestH264.url !== hdUrl ? lowestH264.url : undefined;
      const hevcUrl = bestHevc?.url;

      const mirrorPool =
        bestH264 || fallbackH264Url
          ? [...(bestH264?.urls ?? []), ...directVideoUrls]
          : [...(bestHevc?.urls ?? [])];
      const fallbackUrls = deduplicateUrls(mirrorPool, new Set([hdUrl]));

      const width =
        bestH264?.width ||
        parsePositiveNumber(videoObj.width) ||
        bestHevc?.width;
      const height =
        bestH264?.height ||
        parsePositiveNumber(videoObj.height) ||
        bestHevc?.height;

      results.push({
        id: awemeId,
        platform: 'tiktok',
        type: 'video',
        pageKey,
        pageName,
        url: hdUrl,
        ...(fallbackUrls.length > 0 ? { fallbackUrls } : {}),
        hdUrl,
        ...(sdUrl ? { sdUrl } : {}),
        ...(hevcUrl ? { hevcUrl } : {}),
        thumbnailUrl: videoCover,
        width: width ? Math.round(width) : undefined,
        height: height ? Math.round(height) : undefined,
        durationSec: parsePositiveNumber(videoObj.duration),
        createdAt,
        discoveredAt,
        permalink: postPermalink,
        shortcode: awemeId,
        caption,
        authorName,
        musicTitle,
        musicAuthor,
        source: 'network',
      });
    }
  }

  if (results.length > 0 && musicPlayUrl) {
    const musicId = extractTikTokId(
      musicObj?.id ?? musicObj?.id_str ?? musicObj?.mid,
    );
    results.push({
      id: musicId ? `tt_audio_${musicId}` : `${awemeId}_audio`,
      platform: 'tiktok',
      type: 'audio',
      pageKey,
      pageName,
      url: musicPlayUrl,
      ...(musicFallbackUrls.length > 0 ? { fallbackUrls: musicFallbackUrls } : {}),
      hdUrl: musicPlayUrl,
      thumbnailUrl: musicCover ?? videoCover,
      shortcode: awemeId,
      musicTitle,
      musicAuthor,
      authorName: authorName ?? musicAuthor,
      durationSec: parsePositiveNumber(musicObj?.duration),
      createdAt,
      discoveredAt,
      permalink: postPermalink,
      source: 'network',
    });
  }

  return results;
}

/**
 * Recursively extracts TikTok Videos (H.264 + ByteVC1/HEVC), Photo Mode slides,
 * and companion background music (.mp3) from TikTok API and hydration JSON payloads.
 */
export function extractTikTokMediaFromPayload(
  payload: unknown,
  options: TtExtractOptions,
): MediaItem[] {
  if (!payload || typeof payload !== 'object') return [];

  const pageCtx = detectTikTokPageContext(options.pageUrl);
  const pageKey = options.pageKey || pageCtx.pageKey;
  const pageName = options.pageName || pageCtx.pageName;
  const discoveredAt = options.discoveredAt ?? Date.now();

  let rootUsersMap: Record<string, Record<string, unknown>> | undefined;
  if (
    isPlainRecord(payload) &&
    isPlainRecord(payload.UserModule) &&
    isPlainRecord(payload.UserModule.users)
  ) {
    const map: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(payload.UserModule.users)) {
      if (isPlainRecord(v)) {
        map[k] = v;
      }
    }
    rootUsersMap = map;
  }

  const collected: MediaItem[] = [];
  const visited = new Set<object>();
  let visitedCount = 0;

  function walk(node: unknown, depth: number, ctx: TtWalkContext): void {
    if (depth > MAX_WALK_DEPTH || visitedCount >= MAX_WALK_NODES) return;
    if (!node || typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    visitedCount += 1;

    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, depth + 1, ctx);
      }
      return;
    }

    const obj = node as Record<string, unknown>;

    // Capture page-level author metadata when inside user-detail payloads
    let nextCtx = ctx;
    if (isPlainRecord(obj.userInfo) && isPlainRecord(obj.userInfo.user)) {
      const u = obj.userInfo.user;
      const uniqueId = nonEmptyString(u.uniqueId ?? u.unique_id);
      const nickname = nonEmptyString(u.nickname);
      if (uniqueId || nickname) {
        nextCtx = {
          ...ctx,
          authorUniqueId: uniqueId ?? ctx.authorUniqueId,
          authorName: uniqueId ?? nickname ?? ctx.authorName,
        };
      }
    } else if (isPlainRecord(obj.UserModule) && isPlainRecord(obj.UserModule.users)) {
      const map: Record<string, Record<string, unknown>> = {};
      for (const [k, v] of Object.entries(obj.UserModule.users)) {
        if (isPlainRecord(v)) {
          map[k] = v;
        }
      }
      nextCtx = { ...ctx, usersMap: map };
    }

    if (isTikTokMediaItemNode(obj)) {
      const items = extractItemsFromAwemeNode(
        obj,
        nextCtx,
        pageKey,
        pageName,
        discoveredAt,
      );
      if (items.length > 0) {
        collected.push(...items);
      }
      return;
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') {
        walk(value, depth + 1, nextCtx);
      }
    }
  }

  walk(payload, 0, { usersMap: rootUsersMap });

  return mergeMediaItems([], collected).items;
}

/**
 * Parses TikTok SSR hydration script tags (`#__UNIVERSAL_DATA_FOR_REHYDRATION__`
 * and `#SIGI_STATE`) into normalized `MediaItem[]`.
 */
export function parseTikTokHydrationScripts(
  doc: Document,
  pageUrl: string,
  discoveredAt = Date.now(),
): MediaItem[] {
  if (!doc || typeof doc.querySelectorAll !== 'function') return [];

  const pageCtx = detectTikTokPageContext(pageUrl, doc.title);
  const scripts = doc.querySelectorAll<HTMLScriptElement>(
    'script#__UNIVERSAL_DATA_FOR_REHYDRATION__, script#SIGI_STATE',
  );
  const allItems: MediaItem[] = [];

  for (const script of scripts) {
    const raw = script.textContent;
    if (!raw || raw.length < 20) continue;

    const payloads = parseGraphQLResponseText(raw);
    for (const payload of payloads) {
      const extracted = extractTikTokMediaFromPayload(payload, {
        pageUrl,
        pageKey: pageCtx.pageKey,
        pageName: pageCtx.pageName,
        discoveredAt,
      });
      if (extracted.length > 0) {
        allItems.push(...extracted);
      }
    }
  }

  return mergeMediaItems([], allItems).items;
}
