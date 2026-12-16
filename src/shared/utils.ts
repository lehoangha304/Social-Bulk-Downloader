import type {
  ExtensionSettings,
  FacebookTabType,
  MediaItem,
  MediaType,
  PageContext,
  SpeedPreset,
  TikTokCodecPreference,
} from './types';

export const SPEED_PRESET_CONFIG: Record<
  Exclude<SpeedPreset, 'custom'>,
  { concurrency: number; scrollDelayMs: number; downloadDelayMs: number }
> = {
  safe: {
    concurrency: 1,
    scrollDelayMs: 2500,
    downloadDelayMs: 1200,
  },
  balanced: {
    concurrency: 2,
    scrollDelayMs: 1600,
    downloadDelayMs: 600,
  },
};

export const DEFAULT_FILENAME_TEMPLATE = '{page}/{type}/{date}_{id}';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  language: 'en',
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  speedPreset: 'safe',
  concurrency: SPEED_PRESET_CONFIG.safe.concurrency,
  scrollDelayMs: SPEED_PRESET_CONFIG.safe.scrollDelayMs,
  downloadDelayMs: SPEED_PRESET_CONFIG.safe.downloadDelayMs,
  videoQualityMode: 'auto_hd_mux',
  tiktokCodecPreference: 'h264_first',
  skipDownloaded: true,
  maxAutoScrolls: 0,
  includeSubfolderByType: true,
};

export function createDefaultSettings(
  overrides?: Partial<ExtensionSettings>,
): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...overrides,
  };
}

export function applySpeedPreset(
  settings: ExtensionSettings,
  preset: SpeedPreset,
): ExtensionSettings {
  if (preset === 'custom') {
    return { ...settings, speedPreset: 'custom' };
  }
  const cfg = SPEED_PRESET_CONFIG[preset];
  return {
    ...settings,
    speedPreset: preset,
    concurrency: cfg.concurrency,
    scrollDelayMs: cfg.scrollDelayMs,
    downloadDelayMs: cfg.downloadDelayMs,
  };
}

const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const ILLEGAL_PATH_CHARS_RE = /[<>:"/\\|?*\x00-\x1f]/g;

/**
 * Sanitizes a single path segment (folder or filename stem) so it is safe on both
 * Windows and macOS/Linux filesystems and cannot traverse directories.
 */
export function sanitizePathSegment(segment: string, fallback = 'unknown'): string {
  const cleaned = segment
    .replace(ILLEGAL_PATH_CHARS_RE, '_')
    .replace(/[\s_]+/g, (match) => (match.includes('_') ? '_' : ' '))
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 80)
    .replace(/[.\s]+$/g, '');

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  if (WINDOWS_RESERVED_RE.test(cleaned)) {
    return `_${cleaned}`;
  }
  return cleaned;
}

export function formatDate(timestampMs: number = Date.now()): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) {
    return formatDate(Date.now());
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMediaTypeFolder(type: MediaType): string {
  switch (type) {
    case 'photo':
      return 'photos';
    case 'video':
      return 'videos';
    case 'reel':
      return 'reels';
    case 'audio':
      return 'audio';
  }
}

export function getMediaExtension(
  item: Pick<MediaItem, 'type' | 'url' | 'hdUrl' | 'needsMux'>,
): string {
  if (item.type === 'video' || item.type === 'reel' || item.needsMux) {
    return 'mp4';
  }
  const candidate = item.hdUrl || item.url;
  if (item.type === 'audio') {
    try {
      const pathname = new URL(candidate).pathname.toLowerCase();
      const match = pathname.match(/\.([a-z0-9]{2,5})$/);
      if (match) {
        const ext = match[1];
        if (ext === 'm4a' || ext === 'aac' || ext === 'mp3') {
          return ext;
        }
      }
      if (pathname.includes('.m4a') || pathname.includes('/m4a/')) return 'm4a';
      if (pathname.includes('.aac') || pathname.includes('/aac/')) return 'aac';
    } catch {
      // Ignore invalid URL and use default extension
    }
    return 'mp3';
  }
  try {
    const pathname = new URL(candidate).pathname.toLowerCase();
    const match = pathname.match(/\.([a-z0-9]{2,5})$/);
    if (match) {
      const ext = match[1];
      if (ext === 'jpeg') return 'jpg';
      if (ext === 'jpg' || ext === 'png' || ext === 'webp' || ext === 'gif' || ext === 'heic') {
        return ext;
      }
    }
  } catch {
    // Ignore invalid URL and use default extension
  }
  return 'jpg';
}

/**
 * Formats a Chrome-Downloads-relative filename from a user template like
 * `{page}/{type}/{date}_{id}` while sanitizing every segment for Windows & macOS.
 */
export function formatDownloadFilename(
  template: string,
  item: MediaItem,
  pageContext?: Partial<PageContext> | null,
): string {
  const rawTemplate = (template || DEFAULT_FILENAME_TEMPLATE).trim() || DEFAULT_FILENAME_TEMPLATE;
  const ext = getMediaExtension(item);
  const hasExtToken = rawTemplate.includes('{ext}');

  const rawPage = pageContext?.pageKey || pageContext?.pageName || item.pageKey || item.pageName || 'social';
  const rawAuthor = item.authorName || pageContext?.pageName || rawPage;
  const dateStr = formatDate(item.createdAt ?? item.discoveredAt);
  const platformName = item.platform || pageContext?.platform || 'facebook';

  const tokens: Record<string, string> = {
    '{platform}': sanitizePathSegment(platformName, 'facebook'),
    '{page}': sanitizePathSegment(rawPage, 'social'),
    '{type}': getMediaTypeFolder(item.type),
    '{date}': dateStr,
    '{id}': sanitizePathSegment(item.id, 'media'),
    '{author}': sanitizePathSegment(rawAuthor, 'author'),
    '{ext}': ext,
  };

  let resolved = rawTemplate;
  for (const [token, value] of Object.entries(tokens)) {
    resolved = resolved.replaceAll(token, value);
  }

  const segments = resolved
    .split(/[\\/]+/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..')
    .map((seg) => sanitizePathSegment(seg, 'file'));

  if (segments.length === 0) {
    segments.push('facebook', getMediaTypeFolder(item.type), `${dateStr}_${sanitizePathSegment(item.id, 'media')}`);
  }

  const lastIndex = segments.length - 1;
  const lastSeg = segments[lastIndex];
  if (!hasExtToken && !lastSeg.toLowerCase().endsWith(`.${ext}`)) {
    segments[lastIndex] = `${lastSeg}.${ext}`;
  }

  return segments.join('/');
}

const RESERVED_FB_PATHS = new Set([
  'watch',
  'reel',
  'reels',
  'photo',
  'photos',
  'video',
  'videos',
  'stories',
  'share',
  'shares',
  'marketplace',
  'gaming',
  'events',
  'notifications',
  'messages',
  'bookmarks',
  'friends',
  'memories',
  'saved',
  'settings',
  'help',
  'login',
  'recover',
  'search',
  'hashtag',
  'ads',
]);

export function cleanFacebookTitle(title?: string): string {
  if (!title) return '';
  return title
    .replace(/^\(\d+\+?\)\s*/, '')
    .replace(/\s*[|\-–]\s*Facebook\s*$/i, '')
    .trim();
}

export function cleanInstagramTitle(title?: string): string {
  if (!title) return '';
  return title
    .replace(/^\(\d+\+?\)\s*/, '')
    .replace(/\s*[•|\-–]\s*Instagram(?:\s+photos\s+and\s+videos)?\s*$/i, '')
    .trim();
}

export function cleanTikTokTitle(title?: string): string {
  if (!title) return '';
  return title
    .replace(/^\(\d+\+?\)\s*/, '')
    .replace(/\s*[•|\-–]\s*TikTok(?:\s*-\s*Make Your Day)?\s*$/i, '')
    .replace(/\s+on\s+TikTok\s*$/i, '')
    .trim();
}

export function isSupportedPageContext(ctx?: PageContext | null): ctx is PageContext {
  if (!ctx) return false;
  return Boolean(
    ctx.isSupported ||
      ctx.isFacebook ||
      ctx.isInstagram ||
      ctx.isTikTok ||
      ctx.platform === 'tiktok',
  );
}

function classifyTabSegment(segment?: string | null): FacebookTabType | null {
  if (!segment) return null;
  const lower = segment.toLowerCase();
  if (lower === 'photos_albums' || lower === 'albums' || lower.endsWith('_albums')) {
    return 'albums';
  }
  if (lower.startsWith('photos') || lower === 'media') {
    return 'photos';
  }
  if (lower.startsWith('videos') || lower === 'live_videos') {
    return 'videos';
  }
  if (lower.startsWith('reels')) {
    return 'reels';
  }
  if (lower === 'stories' || lower === 'story') {
    return 'stories';
  }
  return null;
}

function classifyFacebookSubPath(
  parts: string[],
  startIndex: number,
  sk: string | null,
): FacebookTabType | null {
  const seg = parts[startIndex]?.toLowerCase();
  const nextSeg = parts[startIndex + 1]?.toLowerCase();
  if (seg === 'media' && (nextSeg === 'set' || nextSeg === 'albums')) {
    return 'albums';
  }
  return classifyTabSegment(parts[startIndex]) ?? classifyTabSegment(sk);
}

/**
 * Inspects a Facebook URL and document title to extract canonical `pageKey`, `pageName`,
 * and `tabType` (`photos` | `albums` | `videos` | `reels` | `stories` | `profile` | `page` | `group` | `unknown`).
 */
export function detectFacebookPageContext(
  urlString: string,
  pageTitle?: string,
): PageContext {
  const now = Date.now();
  const cleanedTitle = cleanFacebookTitle(pageTitle);

  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return {
      url: urlString,
      pageKey: 'unknown',
      pageName: cleanedTitle || 'Unknown',
      tabType: 'unknown',
      isFacebook: false,
      updatedAt: now,
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isFacebook =
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com');

  if (!isFacebook) {
    return {
      platform: 'facebook',
      url: urlString,
      pageKey: sanitizePathSegment(host, 'external'),
      pageName: cleanedTitle || host,
      tabType: 'unknown',
      isFacebook: false,
      isInstagram: false,
      isSupported: false,
      updatedAt: now,
    };
  }

  const parts = parsed.pathname
    .split('/')
    .map((p) => decodeURIComponent(p))
    .filter(Boolean);

  let pageKey = 'facebook_feed';
  let tabType: FacebookTabType = 'unknown';

  const first = parts[0]?.toLowerCase() ?? '';
  const sk = parsed.searchParams.get('sk')?.toLowerCase() ?? null;

  if (first === 'profile.php') {
    const profileId = parsed.searchParams.get('id');
    pageKey = profileId ? `profile_${profileId}` : 'profile';
    tabType = classifyTabSegment(sk) ?? 'profile';
  } else if (first === 'groups' && parts[1]) {
    pageKey = `group_${parts[1]}`;
    tabType = classifyFacebookSubPath(parts, 2, sk) ?? 'group';
  } else if (first === 'pages' && parts[1]) {
    pageKey = parts[2] ? `${parts[1]}_${parts[2]}` : parts[1];
    tabType = classifyFacebookSubPath(parts, 3, sk) ?? 'page';
  } else if (first === 'stories') {
    pageKey = parts[1] ? `stories_${parts[1]}` : 'stories';
    tabType = 'stories';
  } else if (first === 'media' && (parts[1]?.toLowerCase() === 'set' || parts[1]?.toLowerCase() === 'albums')) {
    const setParam = parsed.searchParams.get('set');
    pageKey = setParam ? sanitizePathSegment(setParam, 'albums') : 'albums';
    tabType = 'albums';
  } else if (first === 'reel' || first === 'reels') {
    pageKey = parts[1] ? `reel_${parts[1]}` : 'reels';
    tabType = 'reels';
  } else if (first === 'watch') {
    pageKey = 'watch';
    tabType = 'videos';
  } else if (first === 'photo' || first === 'photo.php') {
    const setParam = parsed.searchParams.get('set');
    pageKey = setParam ? sanitizePathSegment(setParam, 'photos') : 'photos';
    tabType = 'photos';
  } else if (parts.length > 0 && !RESERVED_FB_PATHS.has(first)) {
    pageKey = parts[0];
    const subTab = classifyFacebookSubPath(parts, 1, sk);
    tabType = subTab ?? 'page';
  } else if (parts.length > 0) {
    pageKey = parts[0];
  }

  const sanitizedKey = sanitizePathSegment(pageKey, 'facebook');
  const pageName =
    cleanedTitle && cleanedTitle.toLowerCase() !== 'facebook'
      ? cleanedTitle
      : sanitizedKey;

  return {
    platform: 'facebook',
    url: urlString,
    pageKey: sanitizedKey,
    pageName,
    tabType,
    isFacebook: true,
    isInstagram: false,
    isSupported: true,
    updatedAt: now,
  };
}

const RESERVED_IG_PATHS = new Set([
  'explore',
  'direct',
  'accounts',
  'stories',
  'reels',
  'reel',
  'p',
  'tv',
  'audio',
  'tags',
  'about',
  'developer',
  'legal',
  'privacy',
  'terms',
  'challenge',
]);

/**
 * Inspects an Instagram URL and document title to extract canonical `pageKey`, `pageName`,
 * and `tabType` (`posts` | `reels` | `stories` | `tagged` | `profile` | `unknown`).
 */
export function detectInstagramPageContext(
  urlString: string,
  pageTitle?: string,
): PageContext {
  const now = Date.now();
  const cleanedTitle = cleanInstagramTitle(pageTitle);

  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return {
      platform: 'instagram',
      url: urlString,
      pageKey: 'ig_unknown',
      pageName: cleanedTitle || 'Unknown',
      tabType: 'unknown',
      isFacebook: false,
      isInstagram: false,
      isSupported: false,
      updatedAt: now,
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isInstagram =
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am';

  if (!isInstagram) {
    return {
      platform: 'instagram',
      url: urlString,
      pageKey: sanitizePathSegment(host, 'external'),
      pageName: cleanedTitle || host,
      tabType: 'unknown',
      isFacebook: false,
      isInstagram: false,
      isSupported: false,
      updatedAt: now,
    };
  }

  const parts = parsed.pathname
    .split('/')
    .map((p) => decodeURIComponent(p))
    .filter(Boolean);

  let pageKey = 'ig_feed';
  let tabType: FacebookTabType = 'unknown';

  const first = parts[0]?.toLowerCase() ?? '';
  const second = parts[1]?.toLowerCase() ?? '';

  if ((first === 'reel' || first === 'reels') && parts[1]) {
    pageKey = `ig_reel_${parts[1]}`;
    tabType = 'reels';
  } else if (first === 'reels') {
    pageKey = 'ig_reels';
    tabType = 'reels';
  } else if (first === 'p' && parts[1]) {
    pageKey = `ig_post_${parts[1]}`;
    tabType = 'posts';
  } else if (first === 'stories') {
    if (parts[1]?.toLowerCase() === 'highlights' && parts[2]) {
      pageKey = `ig_highlights_${parts[2]}`;
    } else if (parts[1]) {
      pageKey = `ig_${parts[1]}`;
    } else {
      pageKey = 'ig_stories';
    }
    tabType = 'stories';
  } else if (first === 'explore') {
    pageKey = 'ig_explore';
    tabType = 'unknown';
  } else if (parts[0] && !RESERVED_IG_PATHS.has(first)) {
    pageKey = `ig_${parts[0]}`;
    if (second === 'reels') {
      tabType = 'reels';
    } else if (second === 'tagged') {
      tabType = 'tagged';
    } else {
      tabType = 'posts';
    }
  } else if (parts[0]) {
    pageKey = `ig_${parts[0]}`;
  }

  const sanitizedKey = sanitizePathSegment(pageKey, 'ig_feed');
  const fallbackName =
    parts[0] && !RESERVED_IG_PATHS.has(first)
      ? `@${parts[0]}`
      : first === 'stories' && parts[1] && parts[1].toLowerCase() !== 'highlights'
        ? `@${parts[1]}`
        : sanitizedKey;
  const pageName =
    cleanedTitle && cleanedTitle.toLowerCase() !== 'instagram'
      ? cleanedTitle
      : fallbackName;

  return {
    platform: 'instagram',
    url: urlString,
    pageKey: sanitizedKey,
    pageName,
    tabType,
    isFacebook: false,
    isInstagram: true,
    isSupported: true,
    updatedAt: now,
  };
}

const RESERVED_TT_PATHS = new Set([
  'foryou',
  'following',
  'explore',
  'friends',
  'live',
  'search',
  'tag',
  'music',
]);

function isTikTokHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'tiktok.com' ||
    host.endsWith('.tiktok.com') ||
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com'
  );
}

/**
 * Inspects a TikTok URL and document title to extract canonical `pageKey`, `pageName`,
 * and `tabType` (`videos` | `posts` | `reposts` | `favorites` | `liked` | `unknown`).
 */
export function detectTikTokPageContext(
  urlString: string,
  pageTitle?: string,
): PageContext {
  const now = Date.now();
  const cleanedTitle = cleanTikTokTitle(pageTitle);

  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return {
      platform: 'tiktok',
      url: urlString,
      pageKey: 'tt_unknown',
      pageName: cleanedTitle || 'Unknown',
      tabType: 'unknown',
      isFacebook: false,
      isInstagram: false,
      isTikTok: false,
      isSupported: false,
      updatedAt: now,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!isTikTokHostname(host)) {
    return {
      platform: 'tiktok',
      url: urlString,
      pageKey: sanitizePathSegment(host, 'external'),
      pageName: cleanedTitle || host,
      tabType: 'unknown',
      isFacebook: false,
      isInstagram: false,
      isTikTok: false,
      isSupported: false,
      updatedAt: now,
    };
  }

  const parts = parsed.pathname
    .split('/')
    .map((p) => decodeURIComponent(p))
    .filter(Boolean);

  let pageKey = 'tt_feed';
  let tabType: FacebookTabType = 'unknown';
  let username: string | null = null;

  const first = parts[0]?.toLowerCase() ?? '';
  const second = parts[1]?.toLowerCase() ?? '';

  if (parts[0]?.startsWith('@') && parts[0].length > 1) {
    username = parts[0].slice(1);
    pageKey = `tt_${username}`;
    if (second === 'photo') {
      tabType = 'posts';
    } else if (second === 'reposts') {
      tabType = 'reposts';
    } else if (second === 'favorites') {
      tabType = 'favorites';
    } else if (second === 'liked') {
      tabType = 'liked';
    } else {
      tabType = 'videos';
    }
  } else if (first && RESERVED_TT_PATHS.has(first)) {
    pageKey = `tt_${first}`;
    tabType = 'unknown';
  } else if ((host === 'vm.tiktok.com' || host === 'vt.tiktok.com') && parts[0]) {
    pageKey = `tt_${parts[0]}`;
    tabType = 'videos';
  } else if (first === 't' && parts[1]) {
    pageKey = `tt_${parts[1]}`;
    tabType = 'videos';
  } else if (parts[0]) {
    pageKey = `tt_${parts[0]}`;
    tabType = 'unknown';
  }

  const sanitizedKey = sanitizePathSegment(pageKey, 'tt_feed');
  const fallbackName = username ? `@${username}` : sanitizedKey;
  const lowerTitle = cleanedTitle.toLowerCase();
  const pageName =
    cleanedTitle && lowerTitle !== 'tiktok' && lowerTitle !== 'tiktok - make your day'
      ? cleanedTitle
      : fallbackName;

  return {
    platform: 'tiktok',
    url: urlString,
    pageKey: sanitizedKey,
    pageName,
    tabType,
    isFacebook: false,
    isInstagram: false,
    isTikTok: true,
    isSupported: true,
    updatedAt: now,
  };
}

/**
 * Unified platform detector supporting Facebook, Instagram, and TikTok URLs.
 */
export function detectPageContext(
  urlString: string,
  pageTitle?: string,
): PageContext {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    if (
      host === 'instagram.com' ||
      host.endsWith('.instagram.com') ||
      host === 'instagr.am'
    ) {
      return detectInstagramPageContext(urlString, pageTitle);
    }
    if (isTikTokHostname(host)) {
      return detectTikTokPageContext(urlString, pageTitle);
    }
  } catch {
    // Fall through to Facebook/external handler
  }
  return detectFacebookPageContext(urlString, pageTitle);
}

function mergeFallbackUrls(
  prevUrls?: string[],
  nextUrls?: string[],
  primaryUrl?: string,
  hdUrl?: string,
): string[] | undefined {
  if (!prevUrls?.length && !nextUrls?.length) {
    return undefined;
  }

  const seen = new Set<string>();
  if (primaryUrl) seen.add(primaryUrl);
  if (hdUrl) seen.add(hdUrl);

  const merged: string[] = [];
  for (const raw of [...(prevUrls ?? []), ...(nextUrls ?? [])]) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    merged.push(trimmed);
  }

  return merged.length > 0 ? merged : undefined;
}

/**
 * Merges incoming MediaItem records into an existing list, deduplicating by `${type}:${id}`
 * while preferring higher-resolution URLs and DASH mux streams when available.
 */
export function mergeMediaItems(
  existing: MediaItem[],
  incoming: MediaItem[],
): { items: MediaItem[]; addedCount: number } {
  const map = new Map<string, MediaItem>();
  for (const item of existing) {
    map.set(`${item.type}:${item.id}`, item);
  }

  let addedCount = 0;
  for (const next of incoming) {
    const key = `${next.type}:${next.id}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, next);
      addedCount += 1;
      continue;
    }

    const mergedUrl = next.hdUrl || next.url || prev.url;
    const mergedHdUrl = next.hdUrl || prev.hdUrl;

    const merged: MediaItem = {
      ...prev,
      ...next,
      platform: next.platform || prev.platform,
      url: mergedUrl,
      hdUrl: mergedHdUrl,
      sdUrl: next.sdUrl || prev.sdUrl,
      hevcUrl: next.hevcUrl || prev.hevcUrl,
      fallbackUrls: mergeFallbackUrls(
        prev.fallbackUrls,
        next.fallbackUrls,
        mergedUrl,
        mergedHdUrl,
      ),
      thumbnailUrl: next.thumbnailUrl || prev.thumbnailUrl,
      dashVideoUrl: next.dashVideoUrl || prev.dashVideoUrl,
      dashAudioUrl: next.dashAudioUrl || prev.dashAudioUrl,
      needsMux: Boolean(
        next.needsMux ||
          prev.needsMux ||
          ((next.dashVideoUrl || prev.dashVideoUrl) &&
            (next.dashAudioUrl || prev.dashAudioUrl) &&
            !(next.hdUrl || prev.hdUrl)),
      ),
      width: Math.max(prev.width ?? 0, next.width ?? 0) || undefined,
      height: Math.max(prev.height ?? 0, next.height ?? 0) || undefined,
      durationSec: next.durationSec ?? prev.durationSec,
      createdAt: prev.createdAt ?? next.createdAt,
      discoveredAt: Math.min(prev.discoveredAt, next.discoveredAt),
      permalink: next.permalink || prev.permalink,
      shortcode: next.shortcode || prev.shortcode,
      slideIndex: next.slideIndex ?? prev.slideIndex,
      albumName: next.albumName || prev.albumName,
      isStory: prev.isStory || next.isStory ? true : (next.isStory ?? prev.isStory),
      caption: next.caption || prev.caption,
      authorName: next.authorName || prev.authorName,
      musicTitle: next.musicTitle || prev.musicTitle,
      musicAuthor: next.musicAuthor || prev.musicAuthor,
      pageName: next.pageName || prev.pageName,
      alreadyDownloaded: Boolean(prev.alreadyDownloaded || next.alreadyDownloaded),
      source:
        prev.source === next.source
          ? prev.source
          : 'hybrid',
    };
    map.set(key, merged);
  }

  return {
    items: Array.from(map.values()),
    addedCount,
  };
}

/**
 * Resolves the best downloadable URL and whether offscreen DASH muxing is required
 * according to the user's `videoQualityMode`.
 */
export function resolveDownloadPlan(
  item: MediaItem,
  videoQualityMode: ExtensionSettings['videoQualityMode'],
  tiktokCodecPreference: TikTokCodecPreference = 'h264_first',
): {
  mode: 'direct' | 'mux';
  directUrl?: string;
  dashVideoUrl?: string;
  dashAudioUrl?: string;
} {
  if (item.type === 'photo' || item.type === 'audio') {
    return {
      mode: 'direct',
      directUrl: item.hdUrl || item.url,
    };
  }

  const canMux = Boolean(item.dashVideoUrl && item.dashAudioUrl);
  if (
    videoQualityMode === 'auto_hd_mux' &&
    canMux &&
    (item.needsMux || !item.hdUrl)
  ) {
    return {
      mode: 'mux',
      dashVideoUrl: item.dashVideoUrl,
      dashAudioUrl: item.dashAudioUrl,
      directUrl: item.hdUrl || item.sdUrl || item.url,
    };
  }

  if (
    item.platform === 'tiktok' &&
    tiktokCodecPreference === 'highest_bitrate' &&
    item.hevcUrl
  ) {
    return {
      mode: 'direct',
      directUrl: item.hevcUrl,
    };
  }

  return {
    mode: 'direct',
    directUrl: item.hdUrl || item.sdUrl || item.url,
  };
}

function isSupportedBatchHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com') ||
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am' ||
    host.endsWith('.instagr.am') ||
    isTikTokHostname(host)
  );
}

/**
 * Extracts, validates, and deduplicates supported Facebook / Instagram / TikTok URLs
 * (`facebook.com`, `fb.com`, `instagram.com`, `instagr.am`, `tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`) from multi-line text.
 */
export function parseBatchUrlsInput(raw: string): string[] {
  if (!raw || !raw.trim()) return [];

  const matches = raw.match(/https?:\/\/[^\s<>"'`]+/gi);
  if (!matches) return [];

  const seen = new Set<string>();
  const results: string[] = [];

  for (const match of matches) {
    const cleaned = match.replace(/[.,;:!?)\]]+$/, '');
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      continue;
    }
    if (!isSupportedBatchHostname(parsed.hostname)) {
      continue;
    }

    const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/';
    const dedupKey = `${parsed.protocol}//${parsed.hostname.toLowerCase()}${normalizedPath}${parsed.search}`;
    if (seen.has(dedupKey)) {
      continue;
    }

    seen.add(dedupKey);
    results.push(cleaned);
  }

  return results;
}
