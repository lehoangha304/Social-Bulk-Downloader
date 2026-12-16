import type { MediaItem, MediaType } from '@shared/types';
import { detectInstagramPageContext, mergeMediaItems } from '@shared/utils';
import {
  parseDashManifestXml,
  parseGraphQLResponseText,
  unescapeFacebookUrl,
} from './parser';

const MAX_WALK_DEPTH = 45;
const MAX_WALK_NODES = 180_000;

export interface IgExtractOptions {
  pageUrl: string;
  pageKey?: string;
  pageName?: string;
  discoveredAt?: number;
}

interface IgWalkContext {
  createdAt?: number;
  caption?: string;
  authorName?: string;
  permalink?: string;
  shortcode?: string;
  albumName?: string;
  isReelContext?: boolean;
  isStory?: boolean;
}

interface IgImageCandidate {
  url: string;
  width: number;
  height: number;
}

interface IgVideoVersion {
  url: string;
  width: number;
  height: number;
  type?: number;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+/i.test(url);
}

function cleanUrl(raw: unknown): string | undefined {
  const unescaped = unescapeFacebookUrl(raw);
  return isHttpUrl(unescaped) ? unescaped : undefined;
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

export function isInstagramHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'instagram.com' || lower.endsWith('.instagram.com') || lower === 'instagr.am';
}

function extractIgId(raw: unknown, stripUserSuffix = true): string | undefined {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{6,}(?:_\d+)?$/.test(trimmed)) {
      return stripUserSuffix ? trimmed.split('_')[0] : trimmed;
    }
    if (/^[a-zA-Z0-9_-]{6,64}$/.test(trimmed)) {
      return trimmed;
    }
  } else if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return String(Math.trunc(raw));
  }
  return undefined;
}

function extractIgCaption(obj: Record<string, unknown>): string | undefined {
  if (isPlainRecord(obj.caption) && typeof obj.caption.text === 'string' && obj.caption.text.trim()) {
    return obj.caption.text.trim();
  }
  if (typeof obj.caption === 'string' && obj.caption.trim()) {
    return obj.caption.trim();
  }
  if (isPlainRecord(obj.edge_media_to_caption) && Array.isArray(obj.edge_media_to_caption.edges)) {
    const firstEdge = obj.edge_media_to_caption.edges[0];
    if (
      isPlainRecord(firstEdge) &&
      isPlainRecord(firstEdge.node) &&
      typeof firstEdge.node.text === 'string' &&
      firstEdge.node.text.trim()
    ) {
      return firstEdge.node.text.trim();
    }
  }
  return undefined;
}

function extractIgAuthor(obj: Record<string, unknown>): string | undefined {
  for (const key of ['user', 'owner']) {
    const nested = obj[key];
    if (isPlainRecord(nested)) {
      if (typeof nested.username === 'string' && nested.username.trim()) {
        return nested.username.trim();
      }
      if (typeof nested.full_name === 'string' && nested.full_name.trim()) {
        return nested.full_name.trim();
      }
    }
  }
  return undefined;
}

function extractImageCandidates(obj: Record<string, unknown>): IgImageCandidate[] {
  const candidates: IgImageCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawUrl: unknown, wRaw: unknown, hRaw: unknown) => {
    const url = cleanUrl(rawUrl);
    if (!url || seen.has(url)) return;
    seen.add(url);
    candidates.push({
      url,
      width: Math.round(parsePositiveNumber(wRaw) ?? 0),
      height: Math.round(parsePositiveNumber(hRaw) ?? 0),
    });
  };

  if (isPlainRecord(obj.image_versions2) && Array.isArray(obj.image_versions2.candidates)) {
    for (const c of obj.image_versions2.candidates) {
      if (isPlainRecord(c)) {
        pushCandidate(c.url, c.width, c.height);
      }
    }
  }

  if (Array.isArray(obj.display_resources)) {
    for (const r of obj.display_resources) {
      if (isPlainRecord(r)) {
        pushCandidate(r.src ?? r.url, r.config_width ?? r.width, r.config_height ?? r.height);
      }
    }
  }

  const dims = isPlainRecord(obj.dimensions) ? obj.dimensions : undefined;
  if (obj.display_url) {
    pushCandidate(
      obj.display_url,
      dims?.width ?? obj.original_width,
      dims?.height ?? obj.original_height,
    );
  }
  if (obj.thumbnail_src) {
    pushCandidate(obj.thumbnail_src, 320, 320);
  }

  candidates.sort((a, b) => b.width * b.height - a.width * a.height);
  return candidates;
}

function pickThumbnailUrl(candidates: IgImageCandidate[]): string | undefined {
  if (candidates.length === 0) return undefined;
  // Prefer a mid-sized candidate (around 320..720px wide) for crisp Side Panel previews
  const mid = candidates.find((c) => c.width >= 320 && c.width <= 720);
  return mid?.url ?? candidates[candidates.length - 1]?.url ?? candidates[0]?.url;
}

function extractVideoVersions(obj: Record<string, unknown>): IgVideoVersion[] {
  const versions: IgVideoVersion[] = [];
  const seen = new Set<string>();

  if (Array.isArray(obj.video_versions)) {
    for (const v of obj.video_versions) {
      if (!isPlainRecord(v)) continue;
      const url = cleanUrl(v.url);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      versions.push({
        url,
        width: Math.round(parsePositiveNumber(v.width) ?? 0),
        height: Math.round(parsePositiveNumber(v.height) ?? 0),
        type: parsePositiveNumber(v.type),
      });
    }
  }

  if (typeof obj.video_url === 'string') {
    const url = cleanUrl(obj.video_url);
    if (url && !seen.has(url)) {
      seen.add(url);
      const dims = isPlainRecord(obj.dimensions) ? obj.dimensions : undefined;
      versions.push({
        url,
        width: Math.round(parsePositiveNumber(dims?.width ?? obj.original_width) ?? 0),
        height: Math.round(parsePositiveNumber(dims?.height ?? obj.original_height) ?? 0),
      });
    }
  }

  versions.sort((a, b) => b.width * b.height - a.width * a.height);
  return versions;
}

const STORY_SUBTREE_KEYS = new Set([
  'reels_media',
  'xdt_api__v1__feed__reels_media__connection',
  'story_bucket',
]);

function extractHighlightTitle(obj: Record<string, unknown>): string | undefined {
  if (typeof obj.title === 'string' && obj.title.trim()) {
    return obj.title.trim();
  }
  if (isPlainRecord(obj.title) && typeof obj.title.text === 'string' && obj.title.text.trim()) {
    return obj.title.text.trim();
  }
  return undefined;
}

function isStoryContainerObj(obj: Record<string, unknown>): boolean {
  if (typeof obj.reel_type === 'string' && obj.reel_type.trim().length > 0) {
    return true;
  }
  if (typeof obj.id === 'string' && obj.id.startsWith('highlight:')) {
    return true;
  }
  if (
    Array.isArray(obj.items) &&
    (obj.expiring_at !== undefined ||
      obj.latest_reel_media !== undefined ||
      obj.seen !== undefined ||
      typeof obj.title === 'string' ||
      obj.is_story === true)
  ) {
    return true;
  }
  return false;
}

function isReelNode(obj: Record<string, unknown>, ctx: IgWalkContext, permalink?: string): boolean {
  if (obj.product_type === 'clips' || obj.is_reel === true) return true;
  if (isPlainRecord(obj.clips_metadata)) return true;
  if (permalink && /\/reels?\//i.test(permalink)) return true;
  if (ctx.isReelContext && !ctx.isStory && obj.product_type !== 'story') return true;
  return false;
}

function buildIgPermalink(
  shortcode: string | undefined,
  isReel: boolean,
  fallback?: string,
): string | undefined {
  if (shortcode) {
    return isReel
      ? `https://www.instagram.com/reel/${shortcode}/`
      : `https://www.instagram.com/p/${shortcode}/`;
  }
  return fallback;
}

function buildSingleMediaItem(
  obj: Record<string, unknown>,
  ctx: IgWalkContext,
  pageKey: string,
  pageName: string,
  discoveredAt: number,
  slideIndex?: number,
): MediaItem | null {
  const shortcode =
    (typeof obj.code === 'string' && obj.code.trim()) ||
    (typeof obj.shortcode === 'string' && obj.shortcode.trim()) ||
    ctx.shortcode;

  const rawId =
    extractIgId(obj.pk, false) ||
    extractIgId(obj.id, slideIndex === undefined) ||
    (shortcode ? (slideIndex ? `${shortcode}_s${slideIndex}` : shortcode) : undefined);

  if (!rawId) return null;

  const createdAt =
    normalizeTimestampMs(obj.taken_at) ??
    normalizeTimestampMs(obj.taken_at_timestamp) ??
    ctx.createdAt;
  const caption = extractIgCaption(obj) ?? ctx.caption;
  const authorName = extractIgAuthor(obj) ?? ctx.authorName;

  const imageCandidates = extractImageCandidates(obj);
  const videoVersions = extractVideoVersions(obj);
  const dashXml =
    typeof obj.video_dash_manifest === 'string' && obj.video_dash_manifest.includes('<')
      ? obj.video_dash_manifest
      : typeof obj.dash_manifest === 'string' && obj.dash_manifest.includes('<')
        ? obj.dash_manifest
        : undefined;
  const dash = dashXml ? parseDashManifestXml(dashXml) : undefined;

  const hasVideo =
    videoVersions.length > 0 ||
    Boolean(dash?.videoUrl) ||
    obj.media_type === 2 ||
    obj.is_video === true ||
    obj.__typename === 'GraphVideo' ||
    obj.__typename === 'XDTGraphVideo';

  if (hasVideo) {
    const bestProg = videoVersions[0];
    const lowestProg = videoVersions.length > 1 ? videoVersions[videoVersions.length - 1] : undefined;
    const hdUrl = bestProg?.url;
    const sdUrl = lowestProg && lowestProg.url !== hdUrl ? lowestProg.url : undefined;
    const dashVideoUrl = dash?.videoUrl;
    const dashAudioUrl = dash?.audioUrl;

    const progPixels = (bestProg?.width ?? 0) * (bestProg?.height ?? 0);
    const dashPixels = (dash?.videoWidth ?? 0) * (dash?.videoHeight ?? 0);
    const dashIsBetter = Boolean(
      dashVideoUrl && dashAudioUrl && (!hdUrl || (dashPixels > 0 && dashPixels > progPixels)),
    );

    const primaryUrl = hdUrl || sdUrl || dashVideoUrl;
    if (!primaryUrl) return null;

    const reel = isReelNode(obj, ctx, ctx.permalink);
    const isStory = Boolean(ctx.isStory || obj.product_type === 'story' || obj.is_story === true);
    const albumName = ctx.albumName;
    const mediaType: MediaType = reel ? 'reel' : 'video';
    const storyFallbackPermalink =
      isStory && authorName
        ? `https://www.instagram.com/stories/${authorName}/${rawId}/`
        : ctx.permalink;
    const permalink = buildIgPermalink(shortcode, reel, storyFallbackPermalink);

    const width =
      parsePositiveNumber(obj.original_width) ??
      bestProg?.width ??
      dash?.videoWidth ??
      imageCandidates[0]?.width;
    const height =
      parsePositiveNumber(obj.original_height) ??
      bestProg?.height ??
      dash?.videoHeight ??
      imageCandidates[0]?.height;

    return {
      id: rawId,
      platform: 'instagram',
      type: mediaType,
      pageKey,
      pageName,
      url: primaryUrl,
      thumbnailUrl: pickThumbnailUrl(imageCandidates),
      hdUrl,
      sdUrl,
      dashVideoUrl,
      dashAudioUrl,
      needsMux: dashIsBetter,
      width: width ? Math.round(width) : undefined,
      height: height ? Math.round(height) : undefined,
      durationSec: parsePositiveNumber(obj.video_duration),
      createdAt,
      discoveredAt,
      permalink,
      shortcode,
      slideIndex,
      albumName,
      ...(isStory ? { isStory: true } : {}),
      caption,
      authorName,
      source: 'network',
    };
  }

  // Photo item
  if (imageCandidates.length === 0) return null;
  const bestImg = imageCandidates[0];
  const isStory = Boolean(ctx.isStory || obj.product_type === 'story' || obj.is_story === true);
  const albumName = ctx.albumName;
  const storyFallbackPermalink =
    isStory && authorName
      ? `https://www.instagram.com/stories/${authorName}/${rawId}/`
      : ctx.permalink;
  const permalink = buildIgPermalink(shortcode, false, storyFallbackPermalink);

  return {
    id: rawId,
    platform: 'instagram',
    type: 'photo',
    pageKey,
    pageName,
    url: bestImg.url,
    hdUrl: bestImg.url,
    thumbnailUrl: pickThumbnailUrl(imageCandidates),
    width: bestImg.width || parsePositiveNumber(obj.original_width),
    height: bestImg.height || parsePositiveNumber(obj.original_height),
    createdAt,
    discoveredAt,
    permalink,
    shortcode,
    slideIndex,
    albumName,
    ...(isStory ? { isStory: true } : {}),
    caption,
    authorName,
    source: 'network',
  };
}

function isMediaLikeRecord(obj: Record<string, unknown>): boolean {
  return Boolean(
    Array.isArray(obj.carousel_media) ||
      isPlainRecord(obj.edge_sidecar_to_children) ||
      Array.isArray(obj.video_versions) ||
      typeof obj.video_url === 'string' ||
      typeof obj.video_dash_manifest === 'string' ||
      isPlainRecord(obj.image_versions2) ||
      typeof obj.display_url === 'string',
  );
}

/**
 * Recursively extracts Instagram Photos, Carousels, Videos, and Reels from GraphQL,
 * REST API (`/api/v1/`), and SSR hydration JSON payloads.
 */
export function extractInstagramMediaFromPayload(
  payload: unknown,
  options: IgExtractOptions,
): MediaItem[] {
  if (!payload || typeof payload !== 'object') return [];

  const pageCtx = detectInstagramPageContext(options.pageUrl);
  const pageKey = options.pageKey || pageCtx.pageKey;
  const pageName = options.pageName || pageCtx.pageName;
  const discoveredAt = options.discoveredAt ?? Date.now();

  const collected: MediaItem[] = [];
  const visited = new Set<object>();
  let visitedCount = 0;

  function walk(node: unknown, depth: number, ctx: IgWalkContext): void {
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
    const shortcode =
      (typeof obj.code === 'string' && obj.code.trim()) ||
      (typeof obj.shortcode === 'string' && obj.shortcode.trim()) ||
      ctx.shortcode;

    const objIsStoryContainer = isStoryContainerObj(obj);
    const isStory =
      ctx.isStory ||
      objIsStoryContainer ||
      obj.product_type === 'story' ||
      obj.is_story === true;
    const albumName =
      (objIsStoryContainer || ctx.isStory ? extractHighlightTitle(obj) : undefined) ??
      ctx.albumName;

    const nextCtx: IgWalkContext = {
      createdAt:
        normalizeTimestampMs(obj.taken_at) ??
        normalizeTimestampMs(obj.taken_at_timestamp) ??
        ctx.createdAt,
      caption: extractIgCaption(obj) ?? ctx.caption,
      authorName: extractIgAuthor(obj) ?? ctx.authorName,
      shortcode,
      albumName,
      isStory,
      permalink:
        buildIgPermalink(
          shortcode,
          isReelNode(obj, { ...ctx, isStory }, ctx.permalink),
          ctx.permalink,
        ) ?? ctx.permalink,
      isReelContext:
        ctx.isReelContext ||
        pageCtx.tabType === 'reels' ||
        obj.product_type === 'clips' ||
        isPlainRecord(obj.clips_metadata),
    };

    // 1. Carousel posts (`carousel_media` in REST/XDT GraphQL)
    if (Array.isArray(obj.carousel_media) && obj.carousel_media.length > 0) {
      obj.carousel_media.forEach((slide, idx) => {
        if (isPlainRecord(slide)) {
          const item = buildSingleMediaItem(
            slide,
            nextCtx,
            pageKey,
            pageName,
            discoveredAt,
            idx + 1,
          );
          if (item) collected.push(item);
        }
      });
      // Do not double-extract parent thumbnail as standalone photo when carousel slides exist
      return;
    }

    // 2. Classic GraphQL sidecar carousel (`edge_sidecar_to_children.edges`)
    if (
      isPlainRecord(obj.edge_sidecar_to_children) &&
      Array.isArray(obj.edge_sidecar_to_children.edges) &&
      obj.edge_sidecar_to_children.edges.length > 0
    ) {
      obj.edge_sidecar_to_children.edges.forEach((edge, idx) => {
        if (isPlainRecord(edge) && isPlainRecord(edge.node)) {
          const item = buildSingleMediaItem(
            edge.node,
            nextCtx,
            pageKey,
            pageName,
            discoveredAt,
            idx + 1,
          );
          if (item) collected.push(item);
        }
      });
      return;
    }

    // 3. Individual media node (Photo, Video, or Reel)
    if (isMediaLikeRecord(obj)) {
      const item = buildSingleMediaItem(obj, nextCtx, pageKey, pageName, discoveredAt);
      if (item) {
        collected.push(item);
      }
    }

    // Recurse into child containers (skipping already-consumed candidate arrays for speed)
    for (const [key, value] of Object.entries(obj)) {
      if (
        key === 'image_versions2' ||
        key === 'video_versions' ||
        key === 'display_resources' ||
        key === 'video_dash_manifest' ||
        key === 'cover_media'
      ) {
        continue;
      }
      if (value && typeof value === 'object') {
        const childCtx =
          STORY_SUBTREE_KEYS.has(key) && !nextCtx.isStory
            ? { ...nextCtx, isStory: true }
            : nextCtx;
        walk(value, depth + 1, childCtx);
      }
    }
  }

  walk(payload, 0, {
    isReelContext: pageCtx.tabType === 'reels',
    isStory: pageCtx.tabType === 'stories',
  });

  return mergeMediaItems([], collected).items;
}

/**
 * Scans SSR hydration `<script type="application/json">` tags on Instagram pages
 * to capture the initial batch of posts/reels rendered without fetch.
 */
export function parseInstagramHydrationScripts(
  doc: Document,
  pageUrl: string,
  discoveredAt = Date.now(),
): MediaItem[] {
  if (!doc || typeof doc.querySelectorAll !== 'function') return [];

  const pageCtx = detectInstagramPageContext(pageUrl, doc.title);
  const scripts = doc.querySelectorAll<HTMLScriptElement>(
    'script[type="application/json"], script[data-sjs]',
  );
  const allItems: MediaItem[] = [];

  for (const script of scripts) {
    const raw = script.textContent;
    if (!raw || raw.length < 40) continue;
    // Quick pre-filter so we avoid parsing unrelated UI localization scripts
    if (
      !raw.includes('image_versions2') &&
      !raw.includes('video_versions') &&
      !raw.includes('video_dash_manifest') &&
      !raw.includes('display_url') &&
      !raw.includes('carousel_media') &&
      !raw.includes('reels_media')
    ) {
      continue;
    }

    const payloads = parseGraphQLResponseText(raw);
    for (const payload of payloads) {
      const extracted = extractInstagramMediaFromPayload(payload, {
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
