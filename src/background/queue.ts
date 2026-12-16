import type {
  DownloadTask,
  ExtensionSettings,
  GuardAlert,
  GuardReason,
  MediaItem,
  PageContext,
  Platform,
  RuntimeMessage,
} from '@shared/types';
import {
  detectPageContext,
  formatDownloadFilename,
  resolveDownloadPlan,
} from '@shared/utils';
import {
  extractMediaFromPayload,
  parseGraphQLResponseText,
} from '../injected/parser';
import {
  extractInstagramMediaFromPayload,
  isInstagramHostname,
  parseInstagramHydrationScripts,
} from '../injected/ig-parser';
import {
  extractTikTokMediaFromPayload,
  isTikTokHostname,
  parseTikTokHydrationScripts,
} from '../injected/tt-parser';

export const MAX_DOWNLOAD_RETRIES = 2;

const SCALED_PHOTO_URL_RE = /(?:\/[sp]\d+x\d+\/|dst-(?:jpg|webp)_[ps]|\/c\d+\.\d+\.\d+\.\d+\/|[?&]stp=[^&]*_[ps]\d+x\d+)/i;

/**
 * Returns true if a photo URL looks like a cropped or scaled Facebook grid thumbnail
 * rather than an original full-resolution CDN image.
 */
export function isScaledOrThumbnailPhotoUrl(url: string): boolean {
  if (!url) return false;
  return SCALED_PHOTO_URL_RE.test(url);
}

/**
 * Returns true when downloading this photo should attempt on-demand full-res HTML resolution.
 */
export function shouldResolveFullResPhoto(item: MediaItem): boolean {
  if (item.type !== 'photo') {
    return false;
  }
  if (item.platform === 'instagram' || item.platform === 'tiktok') {
    return false;
  }
  if (
    item.permalink &&
    /^https?:\/\/(?:[^/]+\.)?(?:instagram\.com|instagr\.am|tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)\//i.test(
      item.permalink,
    )
  ) {
    return false;
  }
  const candidate = item.hdUrl || item.url;
  if (isScaledOrThumbnailPhotoUrl(candidate)) {
    return true;
  }
  if (!item.hdUrl && (/^\d+$/.test(item.id) || Boolean(item.permalink))) {
    return true;
  }
  return false;
}

export function unescapeFacebookUrl(rawUrl: string): string {
  return rawUrl
    .replace(/\\u0026/gi, '&')
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .trim();
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 8) return false;
  return /^https?:\/\//i.test(value);
}

interface PhotoCandidate {
  uri: string;
  priority: number;
  area: number;
}

function collectPhotoCandidatesFromJson(
  node: unknown,
  fbid: string | undefined,
  candidates: PhotoCandidate[],
  visited: Set<object>,
  depth = 0,
  insideMatchingFbid = false,
): void {
  if (!node || typeof node !== 'object' || depth > 25) {
    return;
  }
  if (visited.has(node)) {
    return;
  }
  visited.add(node);

  if (Array.isArray(node)) {
    for (const entry of node) {
      collectPhotoCandidatesFromJson(entry, fbid, candidates, visited, depth + 1, insideMatchingFbid);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  const nodeId = typeof obj.id === 'string' ? obj.id : typeof obj.fbid === 'string' ? obj.fbid : undefined;
  const matchesFbid = insideMatchingFbid || (Boolean(fbid) && nodeId === fbid);

  const imageKeys: Array<{ key: string; basePriority: number }> = [
    { key: 'viewer_image', basePriority: 300 },
    { key: 'photo_image', basePriority: 200 },
    { key: 'image', basePriority: 100 },
  ];

  for (const { key, basePriority } of imageKeys) {
    const imgObj = obj[key];
    if (imgObj && typeof imgObj === 'object' && !Array.isArray(imgObj)) {
      const rec = imgObj as Record<string, unknown>;
      if (isValidHttpUrl(rec.uri)) {
        const uri = unescapeFacebookUrl(rec.uri);
        const w = typeof rec.width === 'number' ? rec.width : 0;
        const h = typeof rec.height === 'number' ? rec.height : 0;
        const fbidBonus = matchesFbid ? 1000 : 0;
        const fullResBonus = isScaledOrThumbnailPhotoUrl(uri) ? 0 : 50;
        candidates.push({
          uri,
          priority: basePriority + fbidBonus + fullResBonus,
          area: w * h,
        });
      }
    }
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') {
      collectPhotoCandidatesFromJson(value, fbid, candidates, visited, depth + 1, matchesFbid);
    }
  }
}

/**
 * Extracts the highest-resolution photo URI (`viewer_image.uri` / `photo_image.uri` / `image.uri`)
 * from Facebook `/photo/?fbid=...` HTML hydration JSON scripts.
 */
export function extractFullResPhotoUrlFromHtml(html: string, fbid?: string): string | null {
  if (!html) return null;

  const candidates: PhotoCandidate[] = [];
  const scriptRe = /<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRe.exec(html)) !== null) {
    let payload = match[1]?.trim() ?? '';
    if (!payload) continue;
    if (payload.startsWith('for (;;);')) {
      payload = payload.slice('for (;;);'.length).trim();
    }
    try {
      const parsed: unknown = JSON.parse(payload);
      collectPhotoCandidatesFromJson(parsed, fbid, candidates, new Set<object>());
    } catch {
      // Ignore malformed JSON blocks and continue scanning
    }
  }

  if (candidates.length === 0) {
    const regexPatterns: Array<{ re: RegExp; priority: number }> = [
      { re: /"viewer_image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 300 },
      { re: /"photo_image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 200 },
      { re: /"image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 100 },
    ];

    for (const { re, priority } of regexPatterns) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null) {
        const uri = unescapeFacebookUrl(m[1]);
        if (isValidHttpUrl(uri)) {
          candidates.push({
            uri,
            priority: priority + (isScaledOrThumbnailPhotoUrl(uri) ? 0 : 50),
            area: 0,
          });
        }
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.area - a.area;
  });

  return candidates[0].uri;
}

/**
 * Fetches Facebook's photo permalink page with credentials to resolve the full-resolution image URL,
 * falling back gracefully to `item.hdUrl || item.url` on any error or missing match.
 */
export function resolveFullResPhotoUrl(
  item: MediaItem,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 12_000,
  forceRefresh = false,
): Promise<string> {
  return resolveFullResPhotoUrlInternal(item, fetchImpl, timeoutMs, forceRefresh);
}

async function resolveFullResPhotoUrlInternal(
  item: MediaItem,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 12_000,
  forceRefresh = false,
): Promise<string> {
  const fallbackUrl = item.hdUrl || item.url;
  if (item.type !== 'photo') {
    return fallbackUrl;
  }
  if (
    item.platform === 'instagram' ||
    item.platform === 'tiktok' ||
    (item.permalink &&
      /^https?:\/\/(?:[^/]+\.)?(?:instagram\.com|instagr\.am|tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)\//i.test(
        item.permalink,
      ))
  ) {
    return fallbackUrl;
  }
  if (!forceRefresh && !shouldResolveFullResPhoto(item)) {
    return fallbackUrl;
  }

  const targetPageUrl = /^\d+$/.test(item.id)
    ? `https://www.facebook.com/photo/?fbid=${encodeURIComponent(item.id)}`
    : item.permalink && /^https?:\/\/(?:[^/]+\.)?facebook\.com\//i.test(item.permalink)
      ? item.permalink
      : null;

  if (!targetPageUrl) {
    return fallbackUrl;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(targetPageUrl, {
      credentials: 'include',
      signal: controller.signal,
    });
    if (!response.ok) {
      return fallbackUrl;
    }
    const html = await response.text();
    const resolved = extractFullResPhotoUrlFromHtml(html, item.id);
    return resolved || fallbackUrl;
  } catch {
    return fallbackUrl;
  } finally {
    clearTimeout(timer);
  }
}

const SCRIPT_TAG_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const REFRESH_TIMEOUT_MS = 12_000;

export class GuardDetectedError extends Error {
  readonly alert: GuardAlert;

  constructor(alert: GuardAlert, message?: string) {
    super(message || `Guard triggered (${alert.reason}) on ${alert.platform}`);
    this.name = 'GuardDetectedError';
    this.alert = alert;
  }
}

function inferItemPlatform(item: MediaItem): Platform {
  if (item.platform) return item.platform;
  if (item.permalink) {
    try {
      const host = new URL(item.permalink).hostname.toLowerCase();
      if (isInstagramHostname(host)) return 'instagram';
      if (isTikTokHostname(host)) return 'tiktok';
    } catch {
      // Ignore invalid URL
    }
    if (/tiktok\.com|tiktokcdn/i.test(item.permalink)) {
      return 'tiktok';
    }
  }
  if (item.url && /tiktok\.com|tiktokcdn/i.test(item.url)) {
    return 'tiktok';
  }
  if (item.hdUrl && /tiktok\.com|tiktokcdn/i.test(item.hdUrl)) {
    return 'tiktok';
  }
  if (item.type === 'audio') {
    return 'tiktok';
  }
  if (item.shortcode && (!item.permalink || !/facebook\.com|fb\.com/i.test(item.permalink))) {
    return 'instagram';
  }
  return 'facebook';
}

function createGuardAlert(
  reason: GuardReason,
  platform: Platform,
  url: string,
  statusCode?: number,
): GuardAlert {
  return {
    id: `guard_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reason,
    platform,
    url,
    statusCode,
    triggeredAt: Date.now(),
    autoPaused: true,
  };
}

function detectGuardFromResponse(
  response: Response,
  fallbackUrl: string,
  platform: Platform,
): GuardAlert | null {
  const finalUrl = response.url || response.headers?.get?.('location') || fallbackUrl;
  if (response.status === 429) {
    return createGuardAlert('rate_limit_429', platform, finalUrl, 429);
  }
  if (/\/verify(?:\/|\b)|verifycenter/i.test(finalUrl)) {
    return createGuardAlert('captcha', platform, finalUrl, response.status || undefined);
  }
  if (/\/checkpoint\b|\/challenge\b/i.test(finalUrl)) {
    return createGuardAlert('checkpoint', platform, finalUrl, response.status || undefined);
  }
  if (
    /\/accounts\/login\b|\/login\.php\b|facebook\.com\/login\b|tiktok\.com\/login\b/i.test(
      finalUrl,
    ) ||
    (platform === 'tiktok' && /\/login(?:\b|\/|\?)/i.test(finalUrl))
  ) {
    return createGuardAlert('login_wall', platform, finalUrl, response.status || undefined);
  }
  return null;
}

function detectTikTokCaptchaInHtml(html: string): boolean {
  if (!html) return false;
  return /id=["'][^"']*captcha-verify[^"']*["']|class=["'][^"']*captcha_verify_container[^"']*["']|verifycenter/i.test(
    html,
  );
}

function extractJsonScriptPayloadsFromHtml(html: string): unknown[] {
  if (!html) return [];
  const payloads: unknown[] = [];
  let match: RegExpExecArray | null;
  SCRIPT_TAG_RE.lastIndex = 0;

  while ((match = SCRIPT_TAG_RE.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    const isJsonScript =
      /\btype\s*=\s*["']application\/json["']/i.test(attrs) ||
      /\bdata-sjs\b/i.test(attrs) ||
      /\bid\s*=\s*["'](?:__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE)["']/i.test(attrs);
    if (!isJsonScript) continue;
    const raw = match[2]?.trim() ?? '';
    if (raw.length < 20) continue;
    const parsed = parseGraphQLResponseText(raw);
    if (parsed.length > 0) {
      payloads.push(...parsed);
    }
  }
  return payloads;
}

function pickRefreshedMatch(candidates: MediaItem[], original: MediaItem): MediaItem | null {
  if (candidates.length === 0) return null;

  const exactId = candidates.find((c) => c.id === original.id && c.type === original.type);
  if (exactId) return exactId;

  const sameId = candidates.find((c) => c.id === original.id);
  if (sameId) return sameId;

  if (original.shortcode) {
    if (original.slideIndex !== undefined) {
      const slideMatch = candidates.find(
        (c) => c.shortcode === original.shortcode && c.slideIndex === original.slideIndex,
      );
      if (slideMatch) return slideMatch;
    }
    const shortcodeMatch = candidates.find(
      (c) => c.shortcode === original.shortcode && c.type === original.type,
    );
    if (shortcodeMatch) return shortcodeMatch;
  }

  if (candidates.length === 1) {
    return candidates[0];
  }

  const sameType = candidates.find((c) => c.type === original.type);
  if (sameType) return sameType;

  if (original.type === 'video' || original.type === 'reel') {
    const anyVideo = candidates.find((c) => c.type === 'video' || c.type === 'reel');
    if (anyVideo) return anyVideo;
  }

  return candidates[0] ?? null;
}

function mergeRefreshedMediaItem(original: MediaItem, fresh: MediaItem): MediaItem | null {
  if (original.type === 'photo') {
    const nextUrl = fresh.hdUrl || fresh.url;
    if (!nextUrl) return null;
    return {
      ...original,
      url: nextUrl,
      hdUrl: fresh.hdUrl || nextUrl,
      fallbackUrls: fresh.fallbackUrls,
      thumbnailUrl: fresh.thumbnailUrl || original.thumbnailUrl,
    };
  }

  if (original.type === 'audio') {
    const nextUrl = fresh.hdUrl || fresh.url;
    if (!nextUrl) return null;
    return {
      ...original,
      url: nextUrl,
      hdUrl: fresh.hdUrl || nextUrl,
      fallbackUrls: fresh.fallbackUrls,
      thumbnailUrl: fresh.thumbnailUrl || original.thumbnailUrl,
      musicTitle: fresh.musicTitle || original.musicTitle,
      musicAuthor: fresh.musicAuthor || original.musicAuthor,
    };
  }

  const hasFreshVideo = Boolean(
    fresh.hdUrl ||
      fresh.hevcUrl ||
      fresh.sdUrl ||
      fresh.url ||
      (fresh.dashVideoUrl && fresh.dashAudioUrl),
  );
  if (!hasFreshVideo) return null;

  return {
    ...original,
    url: fresh.hdUrl || fresh.url || fresh.hevcUrl || fresh.sdUrl || original.url,
    hdUrl: fresh.hdUrl,
    sdUrl: fresh.sdUrl,
    hevcUrl: fresh.hevcUrl,
    fallbackUrls: fresh.fallbackUrls,
    dashVideoUrl: fresh.dashVideoUrl,
    dashAudioUrl: fresh.dashAudioUrl,
    needsMux: Boolean(
      fresh.needsMux || (fresh.dashVideoUrl && fresh.dashAudioUrl && !fresh.hdUrl),
    ),
    thumbnailUrl: fresh.thumbnailUrl || original.thumbnailUrl,
    musicTitle: fresh.musicTitle || original.musicTitle,
    musicAuthor: fresh.musicAuthor || original.musicAuthor,
  };
}

/**
 * Refreshes an expired Facebook, Instagram, or TikTok MediaItem by re-fetching its permalink
 * with credentials and extracting fresh CDN URLs from SSR hydration JSON.
 * Throws `GuardDetectedError` if HTTP 429, checkpoint, login wall, or CAPTCHA is encountered.
 */
export async function refreshExpiredMediaItem(
  item: MediaItem,
  fetchImpl: typeof fetch = fetch,
): Promise<MediaItem | null> {
  const platform = inferItemPlatform(item);

  // 1. Facebook photo: reuse resolveFullResPhotoUrl with forceRefresh=true
  if (platform === 'facebook' && item.type === 'photo') {
    let detectedGuard: GuardAlert | null = null;
    let sawOkResponse = false;

    const wrappedFetch: typeof fetch = async (input, init) => {
      const response = await fetchImpl(input, init);
      const reqUrl = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      const guard = detectGuardFromResponse(response, reqUrl, 'facebook');
      if (guard) {
        detectedGuard = guard;
      } else if (response.ok) {
        sawOkResponse = true;
      }
      return response;
    };

    const resolvedUrl = await resolveFullResPhotoUrl(item, wrappedFetch, REFRESH_TIMEOUT_MS, true);
    if (detectedGuard) {
      throw new GuardDetectedError(detectedGuard);
    }

    const fallbackUrl = item.hdUrl || item.url;
    if (!resolvedUrl || (!sawOkResponse && resolvedUrl === fallbackUrl)) {
      return null;
    }

    return {
      ...item,
      url: resolvedUrl,
      hdUrl: resolvedUrl,
    };
  }

  // 2. Facebook video / reel with permalink
  if (platform === 'facebook') {
    if (!item.permalink || !/^https?:\/\//i.test(item.permalink)) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
    try {
      const response = await fetchImpl(item.permalink, {
        credentials: 'include',
        signal: controller.signal,
      });

      const guard = detectGuardFromResponse(response, item.permalink, 'facebook');
      if (guard) {
        throw new GuardDetectedError(guard);
      }
      if (!response.ok) {
        return null;
      }

      const html = await response.text();
      const payloads = extractJsonScriptPayloadsFromHtml(html);
      const ctx = detectPageContext(item.permalink);
      const extracted: MediaItem[] = [];
      for (const payload of payloads) {
        extracted.push(
          ...extractMediaFromPayload(payload, {
            pageUrl: item.permalink,
            pageKey: item.pageKey || ctx.pageKey,
            pageName: item.pageName || ctx.pageName,
          }),
        );
      }

      const matched = pickRefreshedMatch(extracted, item);
      if (!matched) {
        return null;
      }
      return mergeRefreshedMediaItem(item, matched);
    } catch (err) {
      if (err instanceof GuardDetectedError) {
        throw err;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // 3. TikTok video / photo / audio
  if (platform === 'tiktok') {
    const isTikTokPermalink = Boolean(
      item.permalink &&
        (() => {
          try {
            return isTikTokHostname(new URL(item.permalink).hostname);
          } catch {
            return false;
          }
        })(),
    );
    const targetUrl = isTikTokPermalink
      ? item.permalink!
      : item.shortcode
        ? `https://www.tiktok.com/@_/video/${encodeURIComponent(item.shortcode)}`
        : null;

    if (!targetUrl) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
    try {
      const response = await fetchImpl(targetUrl, {
        credentials: 'include',
        signal: controller.signal,
      });

      const guard = detectGuardFromResponse(response, targetUrl, 'tiktok');
      if (guard) {
        throw new GuardDetectedError(guard);
      }
      if (!response.ok) {
        return null;
      }

      const html = await response.text();
      let extracted: MediaItem[] = [];

      if (typeof DOMParser !== 'undefined') {
        try {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          extracted = parseTikTokHydrationScripts(doc, targetUrl);
        } catch {
          extracted = [];
        }
      }

      if (extracted.length === 0) {
        const payloads = extractJsonScriptPayloadsFromHtml(html);
        const ctx = detectPageContext(targetUrl);
        for (const payload of payloads) {
          extracted.push(
            ...extractTikTokMediaFromPayload(payload, {
              pageUrl: targetUrl,
              pageKey: item.pageKey || ctx.pageKey,
              pageName: item.pageName || ctx.pageName,
            }),
          );
        }
      }

      if (extracted.length === 0 && detectTikTokCaptchaInHtml(html)) {
        const finalUrl = response.url || targetUrl;
        throw new GuardDetectedError(
          createGuardAlert('captcha', 'tiktok', finalUrl, response.status || undefined),
        );
      }

      const matched = pickRefreshedMatch(extracted, item);
      if (!matched) {
        return null;
      }
      return mergeRefreshedMediaItem(item, matched);
    } catch (err) {
      if (err instanceof GuardDetectedError) {
        throw err;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // 4. Instagram photo / video / reel / carousel slide
  const targetUrl =
    item.permalink && /^https?:\/\/(?:[^/]+\.)?(?:instagram\.com|instagr\.am)\//i.test(item.permalink)
      ? item.permalink
      : item.shortcode
        ? `https://www.instagram.com/${item.type === 'reel' ? 'reel' : 'p'}/${encodeURIComponent(item.shortcode)}/`
        : null;

  if (!targetUrl) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(targetUrl, {
      credentials: 'include',
      signal: controller.signal,
    });

    const guard = detectGuardFromResponse(response, targetUrl, 'instagram');
    if (guard) {
      throw new GuardDetectedError(guard);
    }
    if (!response.ok) {
      return null;
    }

    const html = await response.text();
    let extracted: MediaItem[] = [];

    if (typeof DOMParser !== 'undefined') {
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        extracted = parseInstagramHydrationScripts(doc, targetUrl);
      } catch {
        extracted = [];
      }
    }

    if (extracted.length === 0) {
      const payloads = extractJsonScriptPayloadsFromHtml(html);
      const ctx = detectPageContext(targetUrl);
      for (const payload of payloads) {
        extracted.push(
          ...extractInstagramMediaFromPayload(payload, {
            pageUrl: targetUrl,
            pageKey: item.pageKey || ctx.pageKey,
            pageName: item.pageName || ctx.pageName,
          }),
        );
      }
    }

    const matched = pickRefreshedMatch(extracted, item);
    if (!matched) {
      return null;
    }
    return mergeRefreshedMediaItem(item, matched);
  } catch (err) {
    if (err instanceof GuardDetectedError) {
      throw err;
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ChromeDownloadOptions {
  url: string;
  filename: string;
  conflictAction: 'uniquify' | 'overwrite' | 'prompt';
}

export interface MuxRequestParams {
  requestId: string;
  videoUrl: string;
  audioUrl: string;
  mediaId: string;
  onProgress: (progress: number) => void;
}

export type MuxResponse = Extract<RuntimeMessage, { type: 'OFFSCREEN_MUX_RESULT' }>;

export interface AuthenticatedBlobFetchParams {
  requestId: string;
  item: MediaItem;
  url: string;
  fallbackUrls?: string[];
  onProgress: (progress: number, bytesLoaded: number, bytesTotal?: number) => void;
}

export interface AuthenticatedBlobFetchResult {
  success: boolean;
  objectUrl?: string;
  error?: string;
  statusCode?: number;
}

export interface QueueAdapter {
  getSettings: () => ExtensionSettings;
  getPageContext: (pageKey: string) => Partial<PageContext> | undefined;
  resolvePhotoUrl: (item: MediaItem) => Promise<string>;
  refreshMediaItem?: (item: MediaItem) => Promise<MediaItem | null>;
  startDownload: (
    options: ChromeDownloadOptions,
    onDownloadProgress?: (bytesLoaded: number, bytesTotal?: number) => void,
    onChromeDownloadId?: (downloadId: number) => void,
  ) => Promise<void>;
  cancelChromeDownload: (downloadId: number) => Promise<void>;
  muxDashStreams: (params: MuxRequestParams) => Promise<MuxResponse>;
  fetchAuthenticatedBlob?: (
    params: AuthenticatedBlobFetchParams,
  ) => Promise<AuthenticatedBlobFetchResult>;
  revokeObjectUrl: (objectUrl: string) => Promise<void>;
  onQueueUpdated: (tasks: DownloadTask[], queuePaused: boolean) => void;
  onTaskCompleted: (task: DownloadTask) => Promise<void>;
  onGuardTriggered?: (alert: GuardAlert) => void;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const EXPIRED_URL_ERROR_RE =
  /(?:^|[^0-9])(403|410)(?:[^0-9]|$)|FORBIDDEN|EXPIRED|SERVER_FORBIDDEN|SERVER_BAD_CONTENT|HTML_RESPONSE/i;
const GUARD_ERROR_RE =
  /(?:^|[^0-9])429(?:[^0-9]|$)|TOO_MANY_REQUESTS|RATE_LIMIT|CHECKPOINT|LOGIN_WALL|CAPTCHA/i;

function isUserCancelledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /USER_CANCELED|CANCELLED|CANCELED/i.test(msg);
}

function isExpiredUrlError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return EXPIRED_URL_ERROR_RE.test(msg);
}

function isGuardError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return GUARD_ERROR_RE.test(msg);
}

function buildGuardAlertFromError(item: MediaItem, url: string, err: unknown): GuardAlert {
  const msg = err instanceof Error ? err.message : String(err);
  let reason: GuardReason = 'rate_limit_429';
  let statusCode: number | undefined;
  if (/CAPTCHA/i.test(msg)) {
    reason = 'captcha';
  } else if (/CHECKPOINT/i.test(msg)) {
    reason = 'checkpoint';
  } else if (/LOGIN_WALL/i.test(msg)) {
    reason = 'login_wall';
  } else {
    statusCode = 429;
  }
  return createGuardAlert(reason, inferItemPlatform(item), item.permalink || url, statusCode);
}

export class DownloadQueueManager {
  private tasks: DownloadTask[] = [];
  private queuePaused = false;
  private activeCount = 0;
  private lastDispatchAt = 0;
  private pumpScheduled = false;
  private pumping = false;
  private taskCounter = 0;
  private readonly adapter: QueueAdapter;

  constructor(adapter: QueueAdapter) {
    this.adapter = adapter;
  }

  getTasks(): DownloadTask[] {
    return this.tasks.map((t) => ({ ...t }));
  }

  getSerializableSnapshot(): { tasks: DownloadTask[]; queuePaused: boolean } {
    const tasks = this.tasks
      .filter(
        (t) =>
          t.status === 'queued' ||
          t.status === 'downloading' ||
          t.status === 'muxing' ||
          t.status === 'failed',
      )
      .map((t) => ({
        ...t,
        item: { ...t.item },
      }));
    return {
      tasks,
      queuePaused: this.queuePaused,
    };
  }

  loadTasks(tasks: DownloadTask[], paused = false): void {
    const existingIds = new Set(this.tasks.map((t) => t.id));
    let maxCounter = this.taskCounter;

    for (const raw of tasks) {
      if (!raw || !raw.id || !raw.item) continue;
      if (
        raw.status !== 'queued' &&
        raw.status !== 'downloading' &&
        raw.status !== 'muxing' &&
        raw.status !== 'failed'
      ) {
        continue;
      }
      if (existingIds.has(raw.id)) continue;

      const wasInterrupted = raw.status === 'downloading' || raw.status === 'muxing';
      const normalized: DownloadTask = {
        ...raw,
        item: { ...raw.item },
        status: wasInterrupted ? 'queued' : raw.status,
        progress: wasInterrupted ? 0 : raw.progress,
        chromeDownloadId: wasInterrupted ? undefined : raw.chromeDownloadId,
        startedAt: wasInterrupted ? undefined : raw.startedAt,
        bytesLoaded: wasInterrupted ? undefined : raw.bytesLoaded,
        bytesTotal: wasInterrupted ? undefined : raw.bytesTotal,
      };
      this.tasks.push(normalized);
      existingIds.add(normalized.id);

      const counterMatch = /_(\d+)$/.exec(raw.id);
      if (counterMatch) {
        const parsedCounter = Number.parseInt(counterMatch[1], 10);
        if (Number.isFinite(parsedCounter) && parsedCounter > maxCounter) {
          maxCounter = parsedCounter;
        }
      }
    }

    this.taskCounter = Math.max(this.taskCounter, maxCounter, this.tasks.length);
    this.queuePaused = Boolean(paused);

    if (this.tasks.length > 0 || this.queuePaused) {
      this.emitQueueUpdated();
    }
    if (!this.queuePaused && this.tasks.some((t) => t.status === 'queued')) {
      this.schedulePump();
    }
  }

  hydrateTasks(tasks: DownloadTask[], paused = false): void {
    this.loadTasks(tasks, paused);
  }

  isPaused(): boolean {
    return this.queuePaused;
  }

  enqueue(items: MediaItem[], pageContext?: Partial<PageContext> | null): DownloadTask[] {
    if (!items || items.length === 0) {
      return [];
    }

    const settings = this.adapter.getSettings();
    const added: DownloadTask[] = [];
    const now = Date.now();

    for (const item of items) {
      const existingActive = this.tasks.find(
        (t) =>
          t.pageKey === item.pageKey &&
          t.mediaId === item.id &&
          (t.status === 'queued' || t.status === 'downloading' || t.status === 'muxing'),
      );
      if (existingActive) {
        continue;
      }

      const ctx = pageContext ?? this.adapter.getPageContext(item.pageKey);
      const filename = formatDownloadFilename(settings.filenameTemplate, item, ctx);
      this.taskCounter += 1;

      const task: DownloadTask = {
        id: `dl_${now}_${this.taskCounter}`,
        mediaId: item.id,
        pageKey: item.pageKey,
        mediaType: item.type,
        item,
        filename,
        status: 'queued',
        progress: 0,
        retryCount: 0,
        addedAt: now,
      };
      this.tasks.push(task);
      added.push({ ...task });
    }

    if (added.length > 0) {
      this.emitQueueUpdated();
      this.schedulePump();
    }

    return added;
  }

  pause(): void {
    if (this.queuePaused) return;
    this.queuePaused = true;
    this.emitQueueUpdated();
  }

  resume(): void {
    if (!this.queuePaused) return;
    this.queuePaused = false;
    this.emitQueueUpdated();
    this.schedulePump();
  }

  async cancel(taskId: string): Promise<boolean> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return false;

    if (
      task.status === 'completed' ||
      task.status === 'failed' ||
      task.status === 'cancelled' ||
      task.status === 'skipped'
    ) {
      return false;
    }

    const downloadId = task.chromeDownloadId;
    task.status = 'cancelled';
    task.error = undefined;
    this.emitQueueUpdated();

    if (typeof downloadId === 'number') {
      try {
        await this.adapter.cancelChromeDownload(downloadId);
      } catch {
        // Ignore if download already finished
      }
    }

    this.schedulePump();
    return true;
  }

  clearCompleted(): void {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled' && t.status !== 'skipped',
    );
    if (this.tasks.length !== before) {
      this.emitQueueUpdated();
    }
  }

  retryFailed(): number {
    let retried = 0;
    const settings = this.adapter.getSettings();
    for (const task of this.tasks) {
      if (task.status === 'failed') {
        const ctx = this.adapter.getPageContext(task.pageKey);
        task.filename = formatDownloadFilename(settings.filenameTemplate, task.item, ctx);
        task.status = 'queued';
        task.progress = 0;
        task.error = undefined;
        task.retryCount = 0;
        task.chromeDownloadId = undefined;
        retried += 1;
      }
    }
    if (retried > 0) {
      this.emitQueueUpdated();
      this.schedulePump();
    }
    return retried;
  }

  private emitQueueUpdated(): void {
    this.adapter.onQueueUpdated(this.getTasks(), this.queuePaused);
  }

  private schedulePump(): void {
    if (this.pumpScheduled) return;
    this.pumpScheduled = true;
    queueMicrotask(() => {
      this.pumpScheduled = false;
      void this.pump();
    });
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;

    try {
      while (!this.queuePaused) {
        const settings = this.adapter.getSettings();
        const maxConcurrency = Math.max(1, Math.min(3, Math.floor(settings.concurrency || 1)));
        if (this.activeCount >= maxConcurrency) {
          break;
        }

        const nextTask = this.tasks.find((t) => t.status === 'queued');
        if (!nextTask) {
          break;
        }

        const delayMs = Math.max(0, settings.downloadDelayMs || 0);
        if (delayMs > 0 && this.lastDispatchAt > 0) {
          const elapsed = Date.now() - this.lastDispatchAt;
          if (elapsed < delayMs) {
            const sleepFn = this.adapter.sleep ?? defaultSleep;
            await sleepFn(delayMs - elapsed);
          }
        }

        if (this.queuePaused || nextTask.status !== 'queued') {
          continue;
        }

        const currentMaxConcurrency = Math.max(
          1,
          Math.min(3, Math.floor(this.adapter.getSettings().concurrency || 1)),
        );
        if (this.activeCount >= currentMaxConcurrency) {
          break;
        }

        this.lastDispatchAt = Date.now();
        this.activeCount += 1;
        nextTask.status = 'downloading';
        nextTask.startedAt = Date.now();
        nextTask.progress = 0;
        nextTask.error = undefined;
        this.emitQueueUpdated();

        void this.runTask(nextTask).finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.schedulePump();
        });
      }
    } finally {
      this.pumping = false;
    }
  }

  private async runTask(task: DownloadTask): Promise<void> {
    try {
      const settings = this.adapter.getSettings();
      const plan = resolveDownloadPlan(
        task.item,
        settings.videoQualityMode,
        settings.tiktokCodecPreference,
      );

      if (plan.mode === 'mux' && plan.dashVideoUrl && plan.dashAudioUrl) {
        await this.executeMuxOrFallback(task, plan.dashVideoUrl, plan.dashAudioUrl, plan.directUrl);
      } else {
        let downloadUrl = plan.directUrl;
        if (!downloadUrl) {
          throw new Error('No downloadable URL found for media item.');
        }

        if (
          inferItemPlatform(task.item) === 'tiktok' &&
          plan.mode === 'direct' &&
          this.adapter.fetchAuthenticatedBlob
        ) {
          await this.downloadWithRetries(task, downloadUrl, MAX_DOWNLOAD_RETRIES, true);
        } else {
          if (task.item.type === 'photo') {
            downloadUrl = await this.adapter.resolvePhotoUrl(task.item);
          }

          if (this.isTaskCancelled(task)) {
            return;
          }

          await this.downloadWithRetries(task, downloadUrl, MAX_DOWNLOAD_RETRIES);
        }
      }

      if (this.isTaskCancelled(task)) {
        return;
      }

      task.status = 'completed';
      task.progress = 100;
      task.completedAt = Date.now();
      task.error = undefined;
      this.emitQueueUpdated();
      await this.adapter.onTaskCompleted({ ...task });
    } catch (err) {
      if (this.isTaskCancelled(task) || isUserCancelledError(err)) {
        task.status = 'cancelled';
        task.error = undefined;
        this.emitQueueUpdated();
        return;
      }

      if (err instanceof GuardDetectedError) {
        this.emitQueueUpdated();
        return;
      }

      task.status = 'failed';
      task.error = err instanceof Error ? err.message : String(err);
      this.emitQueueUpdated();
    }
  }

  private isTaskCancelled(task: DownloadTask): boolean {
    return task.status === 'cancelled';
  }

  private handleGuardFailure(task: DownloadTask, alert: GuardAlert): void {
    task.status = 'queued';
    task.progress = 0;
    task.chromeDownloadId = undefined;
    task.error = alert.reason;
    this.queuePaused = true;
    this.emitQueueUpdated();
    this.adapter.onGuardTriggered?.(alert);
  }

  private async tryRefreshTaskItem(task: DownloadTask, currentUrl: string): Promise<string | null> {
    if (!this.adapter.refreshMediaItem) {
      return null;
    }
    try {
      const refreshed = await this.adapter.refreshMediaItem(task.item);
      if (!refreshed) {
        return null;
      }
      task.item = { ...task.item, ...refreshed };
      const settings = this.adapter.getSettings();
      const nextPlan = resolveDownloadPlan(
        task.item,
        settings.videoQualityMode,
        settings.tiktokCodecPreference,
      );
      if (task.item.type === 'photo') {
        return task.item.hdUrl || task.item.url || currentUrl;
      }
      return nextPlan.directUrl || task.item.hdUrl || task.item.sdUrl || task.item.url || currentUrl;
    } catch (err) {
      if (err instanceof GuardDetectedError) {
        this.handleGuardFailure(task, err.alert);
        throw err;
      }
      if (isGuardError(err)) {
        const alert = buildGuardAlertFromError(task.item, currentUrl, err);
        this.handleGuardFailure(task, alert);
        throw new GuardDetectedError(alert);
      }
      return null;
    }
  }

  private async runSingleMuxAttempt(
    task: DownloadTask,
    dashVideoUrl: string,
    dashAudioUrl: string,
  ): Promise<{ muxResult: MuxResponse | null; muxError: Error | null }> {
    const requestId = `mux_${task.id}_${Date.now()}`;
    let muxResult: MuxResponse | null = null;
    let muxError: Error | null = null;

    try {
      muxResult = await this.adapter.muxDashStreams({
        requestId,
        videoUrl: dashVideoUrl,
        audioUrl: dashAudioUrl,
        mediaId: task.mediaId,
        onProgress: (pct) => {
          if (this.isTaskCancelled(task)) return;
          task.status = 'muxing';
          task.progress = Math.max(task.progress, Math.min(99, Math.round(pct)));
          this.emitQueueUpdated();
        },
      });

      if (!muxResult.success || !muxResult.objectUrl) {
        muxError = new Error(muxResult.error || 'Offscreen DASH muxing failed.');
      }
    } catch (err) {
      muxError = err instanceof Error ? err : new Error(String(err));
    }

    return { muxResult, muxError };
  }

  private async executeMuxOrFallback(
    task: DownloadTask,
    dashVideoUrl: string,
    dashAudioUrl: string,
    fallbackDirectUrl?: string,
  ): Promise<void> {
    task.status = 'muxing';
    task.progress = 1;
    this.emitQueueUpdated();

    let { muxResult, muxError } = await this.runSingleMuxAttempt(task, dashVideoUrl, dashAudioUrl);

    if (this.isTaskCancelled(task)) {
      if (muxResult?.objectUrl) {
        await this.adapter.revokeObjectUrl(muxResult.objectUrl).catch(() => {});
      }
      return;
    }

    if (muxError && isGuardError(muxError)) {
      const alert = buildGuardAlertFromError(task.item, dashVideoUrl, muxError);
      this.handleGuardFailure(task, alert);
      throw new GuardDetectedError(alert, muxError.message);
    }

    let nextFallbackUrl = fallbackDirectUrl;
    if ((!muxResult?.success || !muxResult.objectUrl) && muxError && isExpiredUrlError(muxError) && this.adapter.refreshMediaItem) {
      const refreshedUrl = await this.tryRefreshTaskItem(task, fallbackDirectUrl || dashVideoUrl);
      const settings = this.adapter.getSettings();
      const refreshedPlan = resolveDownloadPlan(
        task.item,
        settings.videoQualityMode,
        settings.tiktokCodecPreference,
      );
      nextFallbackUrl = refreshedPlan.directUrl || refreshedUrl || nextFallbackUrl;

      if (refreshedPlan.dashVideoUrl && refreshedPlan.dashAudioUrl && !this.isTaskCancelled(task)) {
        const retryAttempt = await this.runSingleMuxAttempt(
          task,
          refreshedPlan.dashVideoUrl,
          refreshedPlan.dashAudioUrl,
        );
        muxResult = retryAttempt.muxResult;
        muxError = retryAttempt.muxError;

        if (this.isTaskCancelled(task)) {
          if (muxResult?.objectUrl) {
            await this.adapter.revokeObjectUrl(muxResult.objectUrl).catch(() => {});
          }
          return;
        }
        if (muxError && isGuardError(muxError)) {
          const alert = buildGuardAlertFromError(task.item, refreshedPlan.dashVideoUrl, muxError);
          this.handleGuardFailure(task, alert);
          throw new GuardDetectedError(alert, muxError.message);
        }
      }
    }

    if (muxResult?.success && muxResult.objectUrl) {
      const objectUrl = muxResult.objectUrl;
      try {
        task.status = 'downloading';
        task.progress = 99;
        this.emitQueueUpdated();
        await this.downloadWithRetries(task, objectUrl, 0);
      } finally {
        await this.adapter.revokeObjectUrl(objectUrl).catch(() => {});
      }
      return;
    }

    // Fallback to progressive directUrl if available
    if (nextFallbackUrl) {
      task.status = 'downloading';
      task.progress = 0;
      task.error = undefined;
      this.emitQueueUpdated();
      await this.downloadWithRetries(task, nextFallbackUrl, MAX_DOWNLOAD_RETRIES);
      return;
    }

    throw muxError ?? new Error('Offscreen DASH muxing failed and no fallback stream is available.');
  }

  private async startTrackedDownloadForTask(
    task: DownloadTask,
    url: string,
    preserveProgress: boolean,
  ): Promise<void> {
    await this.adapter.startDownload(
      {
        url,
        filename: task.filename,
        conflictAction: 'uniquify',
      },
      (bytesLoaded, bytesTotal) => {
        if (this.isTaskCancelled(task)) return;
        task.bytesLoaded = bytesLoaded;
        if (bytesTotal && bytesTotal > 0) {
          task.bytesTotal = bytesTotal;
          const pct = Math.min(99, Math.round((bytesLoaded / bytesTotal) * 100));
          task.progress = preserveProgress ? Math.max(task.progress, pct) : pct;
        }
        this.emitQueueUpdated();
      },
      (downloadId) => {
        task.chromeDownloadId = downloadId;
        this.emitQueueUpdated();
      },
    );
  }

  private async downloadWithRetries(
    task: DownloadTask,
    url: string,
    maxRetries: number,
    useAuthenticatedBlob = false,
  ): Promise<void> {
    let currentUrl = url;
    let currentFallbackUrls = task.item.fallbackUrls;
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (this.isTaskCancelled(task)) {
        return;
      }

      if (attempt > 0) {
        task.retryCount = attempt;
        task.progress = 0;
        task.chromeDownloadId = undefined;
        this.emitQueueUpdated();

        const sleepFn = this.adapter.sleep ?? defaultSleep;
        const backoffMs = Math.max(500, this.adapter.getSettings().downloadDelayMs || 500);
        await sleepFn(backoffMs);

        if (this.isTaskCancelled(task)) {
          return;
        }

        if (this.adapter.refreshMediaItem && (isExpiredUrlError(lastError) || attempt >= 1)) {
          const refreshedUrl = await this.tryRefreshTaskItem(task, currentUrl);
          if (refreshedUrl) {
            currentUrl = refreshedUrl;
            currentFallbackUrls = task.item.fallbackUrls;
          }
        }
      }

      try {
        if (useAuthenticatedBlob && this.adapter.fetchAuthenticatedBlob) {
          const requestId = `blob_${task.id}_${Date.now()}_${attempt}`;
          const blobResult = await this.adapter.fetchAuthenticatedBlob({
            requestId,
            item: task.item,
            url: currentUrl,
            fallbackUrls: currentFallbackUrls,
            onProgress: (progress, bytesLoaded, bytesTotal) => {
              if (this.isTaskCancelled(task)) return;
              task.bytesLoaded = bytesLoaded;
              if (bytesTotal && bytesTotal > 0) {
                task.bytesTotal = bytesTotal;
              }
              if (Number.isFinite(progress)) {
                task.progress = Math.max(task.progress, Math.min(99, Math.round(progress)));
              } else if (bytesTotal && bytesTotal > 0) {
                task.progress = Math.min(99, Math.round((bytesLoaded / bytesTotal) * 100));
              }
              this.emitQueueUpdated();
            },
          });

          if (!blobResult.success || !blobResult.objectUrl) {
            const statusPart =
              typeof blobResult.statusCode === 'number' ? `HTTP ${blobResult.statusCode}` : '';
            const msg =
              [statusPart, blobResult.error].filter(Boolean).join(' ') ||
              'Authenticated blob fetch failed.';
            throw new Error(msg);
          }

          const objectUrl = blobResult.objectUrl;
          try {
            if (this.isTaskCancelled(task)) {
              return;
            }
            task.progress = Math.max(task.progress, 99);
            this.emitQueueUpdated();
            await this.startTrackedDownloadForTask(task, objectUrl, true);
            return;
          } finally {
            await this.adapter.revokeObjectUrl(objectUrl).catch(() => {});
          }
        }

        await this.startTrackedDownloadForTask(task, currentUrl, false);
        return;
      } catch (err) {
        lastError = err;
        if (this.isTaskCancelled(task) || isUserCancelledError(err)) {
          throw err;
        }
        if (err instanceof GuardDetectedError) {
          this.handleGuardFailure(task, err.alert);
          throw err;
        }
        if (isGuardError(err)) {
          const alert = buildGuardAlertFromError(task.item, currentUrl, err);
          this.handleGuardFailure(task, alert);
          throw new GuardDetectedError(alert, err instanceof Error ? err.message : String(err));
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
