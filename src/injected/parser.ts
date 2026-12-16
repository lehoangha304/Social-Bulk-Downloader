import type { MediaItem, MediaType } from '@shared/types';
import { detectFacebookPageContext } from '@shared/utils';

const XSSI_PREFIX_RE = /^(?:for\s*\(\s*;\s*;\s*\)\s*;?|while\s*\(\s*1\s*\)\s*;?)\s*/;

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&#x2F;': '/',
  '&#x2f;': '/',
  '&#x3D;': '=',
  '&#x3d;': '=',
  '&#38;': '&',
  '&#x26;': '&',
};

const MAX_WALK_DEPTH = 50;
const MAX_WALK_NODES = 200_000;

export interface DashRepresentation {
  id?: string;
  url: string;
  mimeType?: string;
  contentType?: 'video' | 'audio';
  codecs?: string;
  width?: number;
  height?: number;
  bandwidth?: number;
  qualityLabel?: string;
}

export interface DashParseResult {
  videoUrl?: string;
  audioUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  videoBandwidth?: number;
  videoCodecs?: string;
  audioBandwidth?: number;
  audioCodecs?: string;
  videoRepresentations: DashRepresentation[];
  audioRepresentations: DashRepresentation[];
}

export interface ExtractOptions {
  pageUrl: string;
  pageKey?: string;
  pageName?: string;
  discoveredAt?: number;
}

interface WalkContext {
  createdAt?: number;
  caption?: string;
  authorName?: string;
  permalink?: string;
  albumName?: string;
  isReelContext?: boolean;
  isStoryContext?: boolean;
}

interface ImageCandidate {
  url: string;
  width?: number;
  height?: number;
  tier: number; // 3=viewer_image, 2=photo_image/full/images[], 1=image, 0=thumbnail
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Decodes HTML/XML entities (e.g. `&amp;`, `&#38;`, `&#x26;`) commonly found in
 * Facebook DASH MPD `<BaseURL>` tags and serialized attributes.
 */
export function decodeXmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&(?:amp|lt|gt|quot|apos|#39|#38|#x26|#x2F|#x2f|#x3D|#x3d);/g, (entity) => {
      return HTML_ENTITY_MAP[entity] ?? entity;
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

/**
 * Unescapes Facebook CDN/GraphQL URLs containing `\u0026`, `\/`, `&amp;`, etc.
 */
export function unescapeFacebookUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let url = raw.trim();
  if (!url) return '';

  // Decode \uXXXX escapes (such as \u0026 -> &) and escaped slashes (\/ -> /)
  if (url.includes('\\')) {
    url = url
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16)),
      )
      .replace(/\\\//g, '/');
  }

  // Decode XML/HTML entities (sometimes double-encoded as &amp;amp;)
  for (let i = 0; i < 2 && url.includes('&'); i++) {
    const decoded = decodeXmlEntities(url);
    if (decoded === url) break;
    url = decoded;
  }

  return url.trim();
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+/i.test(url);
}

function cleanHttpUrl(raw: unknown): string | undefined {
  const unescaped = unescapeFacebookUrl(raw);
  return isHttpUrl(unescaped) ? unescaped : undefined;
}

/**
 * Strips Facebook's XSSI protection prefix (`for (;;);`) from JSON payloads.
 */
export function stripXssiPrefix(text: string): string {
  if (!text) return '';
  const withoutBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return withoutBom.trimStart().replace(XSSI_PREFIX_RE, '').trimStart();
}

/**
 * Parses a GraphQL or streamed NDJSON response body into an array of decoded JSON values.
 * Safely strips `for (;;);` prefixes and handles multi-line NDJSON chunks.
 */
export function parseGraphQLResponseText(text: string): unknown[] {
  const cleaned = stripXssiPrefix(text);
  if (!cleaned) return [];

  try {
    const parsed: unknown = JSON.parse(cleaned);
    return parsed !== null && typeof parsed === 'object' ? [parsed] : [];
  } catch {
    // Fall through to line-by-line NDJSON parsing
  }

  const results: unknown[] = [];
  const lines = cleaned.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = stripXssiPrefix(rawLine).trim();
    if (!line) continue;
    // Skip lines that obviously aren't JSON objects/arrays
    const firstChar = line[0];
    if (firstChar !== '{' && firstChar !== '[') continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (parsed !== null && typeof parsed === 'object') {
        results.push(parsed);
      }
    } catch {
      // Ignore malformed/partial NDJSON lines
    }
  }

  return results;
}

function parseXmlAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrText)) !== null) {
    const key = match[1];
    const val = decodeXmlEntities(match[2] ?? match[3] ?? '');
    attrs[key] = val;
  }
  return attrs;
}

function parsePositiveInt(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val);
  }
  if (typeof val === 'string' && val.trim()) {
    const n = Number(val.trim());
    if (Number.isFinite(n) && n > 0) {
      return Math.round(n);
    }
  }
  return undefined;
}

function extractBaseUrlFromBlock(block: string): string | undefined {
  const baseUrlMatch = /<BaseURL\b[^>]*>([\s\S]*?)<\/BaseURL>/i.exec(block);
  if (!baseUrlMatch) return undefined;
  let inner = baseUrlMatch[1].trim();
  const cdataMatch = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(inner);
  if (cdataMatch) {
    inner = cdataMatch[1].trim();
  }
  return cleanHttpUrl(inner);
}

function classifyTrackType(
  mimeType?: string,
  contentType?: string,
  codecs?: string,
): 'video' | 'audio' | undefined {
  const ct = (contentType || '').toLowerCase();
  if (ct === 'video' || ct.startsWith('video/')) return 'video';
  if (ct === 'audio' || ct.startsWith('audio/')) return 'audio';

  const mt = (mimeType || '').toLowerCase();
  if (mt.startsWith('video/')) return 'video';
  if (mt.startsWith('audio/')) return 'audio';

  const c = (codecs || '').toLowerCase();
  if (/(avc1|hev1|hvc1|vp0?9|av01)/.test(c)) return 'video';
  if (/(mp4a|opus|vorbis|ec-3|ac-3|flac)/.test(c)) return 'audio';

  return undefined;
}

function isH264Codec(codecs?: string): boolean {
  return Boolean(codecs && /avc1/i.test(codecs));
}

function isAacCodec(codecs?: string, mimeType?: string): boolean {
  if (codecs && /mp4a/i.test(codecs)) return true;
  if (!codecs && mimeType && /audio\/mp4/i.test(mimeType)) return true;
  return false;
}

function compareVideoReps(a: DashRepresentation, b: DashRepresentation): number {
  const aPixels = (a.width ?? 0) * (a.height ?? 0);
  const bPixels = (b.width ?? 0) * (b.height ?? 0);
  if (aPixels !== bPixels) return bPixels - aPixels;

  const aMaxDim = Math.max(a.width ?? 0, a.height ?? 0);
  const bMaxDim = Math.max(b.width ?? 0, b.height ?? 0);
  if (aMaxDim !== bMaxDim) return bMaxDim - aMaxDim;

  return (b.bandwidth ?? 0) - (a.bandwidth ?? 0);
}

function compareAudioReps(a: DashRepresentation, b: DashRepresentation): number {
  return (b.bandwidth ?? 0) - (a.bandwidth ?? 0);
}

/**
 * Parses a Facebook DASH MPD XML manifest into separate video and audio representations.
 * Selects the highest-resolution/bandwidth H.264 (`avc1`) video stream and highest-bandwidth
 * AAC (`mp4a`) audio stream so offscreen pure-JS MP4 muxing succeeds reliably.
 */
export function parseDashManifestXml(xml: string): DashParseResult {
  const empty: DashParseResult = {
    videoRepresentations: [],
    audioRepresentations: [],
  };
  if (!xml || typeof xml !== 'string' || !xml.includes('<')) {
    return empty;
  }

  const videoReps: DashRepresentation[] = [];
  const audioReps: DashRepresentation[] = [];

  const adaptationSetRe = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/gi;
  let asetMatch: RegExpExecArray | null;
  let foundAdaptationSet = false;

  while ((asetMatch = adaptationSetRe.exec(xml)) !== null) {
    foundAdaptationSet = true;
    const asetAttrs = parseXmlAttributes(asetMatch[1]);
    const asetBody = asetMatch[2];
    const asetBaseUrl = extractBaseUrlFromBlock(asetBody);

    const repRe = /<Representation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Representation>)/gi;
    let repMatch: RegExpExecArray | null;
    while ((repMatch = repRe.exec(asetBody)) !== null) {
      const repAttrs = parseXmlAttributes(repMatch[1]);
      const repBody = repMatch[2] ?? '';
      const url = extractBaseUrlFromBlock(repBody) ?? asetBaseUrl;
      if (!url) continue;

      const mimeType = repAttrs.mimeType || asetAttrs.mimeType;
      const contentTypeRaw = repAttrs.contentType || asetAttrs.contentType;
      const codecs = repAttrs.codecs || asetAttrs.codecs;
      const trackType = classifyTrackType(mimeType, contentTypeRaw, codecs);
      if (!trackType) continue;

      const rep: DashRepresentation = {
        id: repAttrs.id,
        url,
        mimeType,
        contentType: trackType,
        codecs,
        width: parsePositiveInt(repAttrs.width || asetAttrs.width),
        height: parsePositiveInt(repAttrs.height || asetAttrs.height),
        bandwidth: parsePositiveInt(repAttrs.bandwidth || asetAttrs.bandwidth),
        qualityLabel: repAttrs.FBQualityLabel || repAttrs.qualityLabel,
      };

      if (trackType === 'video') {
        videoReps.push(rep);
      } else {
        audioReps.push(rep);
      }
    }
  }

  // Fallback if <Representation> appeared outside an <AdaptationSet> block
  if (!foundAdaptationSet) {
    const repRe = /<Representation\b([^>]*)>([\s\S]*?)<\/Representation>/gi;
    let repMatch: RegExpExecArray | null;
    while ((repMatch = repRe.exec(xml)) !== null) {
      const repAttrs = parseXmlAttributes(repMatch[1]);
      const repBody = repMatch[2] ?? '';
      const url = extractBaseUrlFromBlock(repBody);
      if (!url) continue;

      const trackType = classifyTrackType(
        repAttrs.mimeType,
        repAttrs.contentType,
        repAttrs.codecs,
      );
      if (!trackType) continue;

      const rep: DashRepresentation = {
        id: repAttrs.id,
        url,
        mimeType: repAttrs.mimeType,
        contentType: trackType,
        codecs: repAttrs.codecs,
        width: parsePositiveInt(repAttrs.width),
        height: parsePositiveInt(repAttrs.height),
        bandwidth: parsePositiveInt(repAttrs.bandwidth),
        qualityLabel: repAttrs.FBQualityLabel || repAttrs.qualityLabel,
      };
      if (trackType === 'video') {
        videoReps.push(rep);
      } else {
        audioReps.push(rep);
      }
    }
  }

  const h264Videos = videoReps.filter((r) => isH264Codec(r.codecs));
  const preferredVideos = (h264Videos.length > 0 ? h264Videos : videoReps)
    .slice()
    .sort(compareVideoReps);

  const aacAudios = audioReps.filter((r) => isAacCodec(r.codecs, r.mimeType));
  const preferredAudios = (aacAudios.length > 0 ? aacAudios : audioReps)
    .slice()
    .sort(compareAudioReps);

  const bestVideo = preferredVideos[0];
  const bestAudio = preferredAudios[0];

  return {
    videoUrl: bestVideo?.url,
    audioUrl: bestAudio?.url,
    videoWidth: bestVideo?.width,
    videoHeight: bestVideo?.height,
    videoBandwidth: bestVideo?.bandwidth,
    videoCodecs: bestVideo?.codecs,
    audioBandwidth: bestAudio?.bandwidth,
    audioCodecs: bestAudio?.codecs,
    videoRepresentations: videoReps,
    audioRepresentations: audioReps,
  };
}

function normalizeTimestampMs(raw: unknown): number | undefined {
  let num: number | undefined;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    num = raw;
  } else if (typeof raw === 'string' && /^\d{9,15}$/.test(raw.trim())) {
    num = Number(raw.trim());
  }
  if (!num || !Number.isFinite(num) || num <= 0) return undefined;
  // Unix timestamps in seconds (~1.7e9) -> convert to milliseconds
  return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
}

function extractCreatedAt(obj: Record<string, unknown>): number | undefined {
  return (
    normalizeTimestampMs(obj.creation_time) ??
    normalizeTimestampMs(obj.publish_time) ??
    normalizeTimestampMs(obj.created_time) ??
    normalizeTimestampMs(obj.timestamp)
  );
}

function extractCaption(obj: Record<string, unknown>): string | undefined {
  if (isPlainRecord(obj.message) && typeof obj.message.text === 'string' && obj.message.text.trim()) {
    return obj.message.text.trim();
  }
  if (isPlainRecord(obj.caption) && typeof obj.caption.text === 'string' && obj.caption.text.trim()) {
    return obj.caption.text.trim();
  }
  if (typeof obj.caption === 'string' && obj.caption.trim()) {
    return obj.caption.trim();
  }
  if (
    isPlainRecord(obj.savable_description) &&
    typeof obj.savable_description.text === 'string' &&
    obj.savable_description.text.trim()
  ) {
    return obj.savable_description.text.trim();
  }
  if (
    isPlainRecord(obj.title) &&
    typeof obj.title.text === 'string' &&
    obj.title.text.trim()
  ) {
    return obj.title.text.trim();
  }
  if (typeof obj.accessibility_caption === 'string' && obj.accessibility_caption.trim()) {
    return obj.accessibility_caption.trim();
  }
  return undefined;
}

function extractAuthorName(obj: Record<string, unknown>): string | undefined {
  for (const key of ['owner', 'author', 'from', 'video_owner']) {
    const candidate = obj[key];
    if (isPlainRecord(candidate) && typeof candidate.name === 'string' && candidate.name.trim()) {
      return candidate.name.trim();
    }
  }
  if (Array.isArray(obj.actors)) {
    for (const actor of obj.actors) {
      if (isPlainRecord(actor) && typeof actor.name === 'string' && actor.name.trim()) {
        return actor.name.trim();
      }
    }
  }
  return undefined;
}

function extractAlbumName(obj: Record<string, unknown>): string | undefined {
  if (isPlainRecord(obj.album)) {
    if (typeof obj.album.name === 'string' && obj.album.name.trim()) {
      return obj.album.name.trim();
    }
    if (
      isPlainRecord(obj.album.title) &&
      typeof obj.album.title.text === 'string' &&
      obj.album.title.text.trim()
    ) {
      return obj.album.title.text.trim();
    }
  }
  if (isPlainRecord(obj.media_set)) {
    if (
      isPlainRecord(obj.media_set.title) &&
      typeof obj.media_set.title.text === 'string' &&
      obj.media_set.title.text.trim()
    ) {
      return obj.media_set.title.text.trim();
    }
    if (typeof obj.media_set.name === 'string' && obj.media_set.name.trim()) {
      return obj.media_set.name.trim();
    }
  }
  const typename = typeof obj.__typename === 'string' ? obj.__typename : '';
  if (
    typename === 'Album' ||
    typename === 'MediaSet' ||
    typename === 'PhotoAlbum' ||
    typename === 'PagePhotoAlbum' ||
    typename.endsWith('MediaSet')
  ) {
    if (isPlainRecord(obj.title) && typeof obj.title.text === 'string' && obj.title.text.trim()) {
      return obj.title.text.trim();
    }
    if (typeof obj.name === 'string' && obj.name.trim()) {
      return obj.name.trim();
    }
  }
  return undefined;
}

function isStoryContainerOrNode(
  obj: Record<string, unknown>,
  permalink?: string,
): boolean {
  if (obj.is_story === true || obj.is_story === 1) return true;
  const typename = typeof obj.__typename === 'string' ? obj.__typename : '';
  if (
    typename === 'UnifiedStoryBucket' ||
    typename === 'StoryBucket' ||
    typename === 'StoryCard' ||
    /StoryBucket|StoryCard/i.test(typename)
  ) {
    return true;
  }
  if (obj.bucket_type !== undefined && obj.bucket_type !== null) {
    return true;
  }
  if (isPlainRecord(obj.story_bucket) || isPlainRecord(obj.story_card)) {
    return true;
  }
  if (permalink && /\/stories\//i.test(permalink)) {
    return true;
  }
  return false;
}

function isFacebookPermalink(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.com' ||
      host.endsWith('.fb.com') ||
      host === 'fb.watch'
    );
  } catch {
    return false;
  }
}

function extractPermalink(obj: Record<string, unknown>): string | undefined {
  for (const key of ['permalink_url', 'wwwURL', 'permalink', 'url', 'share_url']) {
    const url = cleanHttpUrl(obj[key]);
    if (url && isFacebookPermalink(url)) {
      return url;
    }
  }
  return undefined;
}

function extractStringId(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return undefined;
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function isThumbnailUrlPattern(url: string): boolean {
  // Facebook thumbnail / cropped CDN markers: /s320x320/, /p206x206/, /c0.0.x.y/, stp=...s320x320...
  if (/(?:\/|_)(?:s\d{2,3}x\d{2,3}|p\d{2,3}x\d{2,3}|c\d+\.)/i.test(url)) {
    return true;
  }
  if (/[?&]stp=[^&]*(?:s\d{2,3}x\d{2,3}|p\d{2,3}x\d{2,3}|c\d+\.)/i.test(url)) {
    return true;
  }
  return false;
}

function isNonContentAssetUrl(url: string): boolean {
  return (
    /\/rsrc\.php\//i.test(url) ||
    /\/emoji\.php\//i.test(url) ||
    /static\.xx\.fbcdn\.net\/rsrc/i.test(url)
  );
}

function collectImageCandidates(
  raw: unknown,
  tier: number,
  out: ImageCandidate[],
): void {
  if (!raw) return;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      collectImageCandidates(entry, tier, out);
    }
    return;
  }
  if (typeof raw === 'string') {
    const url = cleanHttpUrl(raw);
    if (url && !isNonContentAssetUrl(url)) {
      out.push({ url, tier });
    }
    return;
  }
  if (!isPlainRecord(raw)) return;

  const url = cleanHttpUrl(raw.uri ?? raw.url ?? raw.src);
  if (url && !isNonContentAssetUrl(url)) {
    out.push({
      url,
      width: parsePositiveInt(raw.width),
      height: parsePositiveInt(raw.height),
      tier,
    });
  }
}

function scoreImageCandidate(c: ImageCandidate): number {
  const thumbPenalty = isThumbnailUrlPattern(c.url) ? -1_000_000_000 : 0;
  const pixels = (c.width ?? 0) * (c.height ?? 0);
  return thumbPenalty + c.tier * 10_000_000 + pixels;
}

function isVideoObject(obj: Record<string, unknown>): boolean {
  const typename = typeof obj.__typename === 'string' ? obj.__typename : '';
  if (
    typename === 'Video' ||
    typename === 'Reel' ||
    typename === 'ShortFormVideo' ||
    typename === 'XFBVideo'
  ) {
    return true;
  }

  const videoKeys = [
    'browser_native_hd_url',
    'playable_url_quality_hd',
    'hd_src',
    'hd_src_no_ratelimit',
    'browser_native_sd_url',
    'playable_url',
    'sd_src',
    'sd_src_no_ratelimit',
    'videoDeliveryResponseFragment',
    'videoDeliveryLegacyFields',
    'video_delivery_response',
    'dash_manifest',
    'dash_manifest_xml',
    'dash_manifests',
  ];

  return videoKeys.some((k) => obj[k] !== undefined && obj[k] !== null);
}

function collectDashXmlStrings(raw: unknown, out: string[]): void {
  if (!raw) return;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.includes('<MPD') || trimmed.includes('<AdaptationSet') || trimmed.includes('<Representation')) {
      out.push(trimmed);
    }
    return;
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      collectDashXmlStrings(item, out);
    }
    return;
  }
  if (isPlainRecord(raw)) {
    for (const key of ['manifest_xml', 'dash_manifest_xml', 'dash_manifest', 'xml', 'manifest']) {
      if (typeof raw[key] === 'string') {
        collectDashXmlStrings(raw[key], out);
      }
    }
  }
}

function collectProgressiveUrls(
  raw: unknown,
  hdUrls: Array<{ url: string; width?: number; height?: number }>,
  sdUrls: Array<{ url: string; width?: number; height?: number }>,
): void {
  if (!Array.isArray(raw)) return;
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const url = cleanHttpUrl(entry.progressive_url ?? entry.url ?? entry.uri);
    if (!url) continue;

    const meta = isPlainRecord(entry.metadata) ? entry.metadata : entry;
    const quality = String(meta.quality ?? meta.quality_label ?? '').toUpperCase();
    const width = parsePositiveInt(meta.width ?? entry.width);
    const height = parsePositiveInt(meta.height ?? entry.height);

    if (quality === 'HD' || quality.includes('720') || quality.includes('1080')) {
      hdUrls.push({ url, width, height });
    } else if (quality === 'SD') {
      sdUrls.push({ url, width, height });
    } else if ((height ?? 0) >= 720 || (width ?? 0) >= 1280) {
      hdUrls.push({ url, width, height });
    } else {
      sdUrls.push({ url, width, height });
    }
  }
}

function isReelNode(
  obj: Record<string, unknown>,
  ctx: WalkContext,
  permalink: string | undefined,
  isReelsPage: boolean,
): boolean {
  if (obj.is_reel === true || obj.is_reel === 1) return true;
  if (
    typeof obj.video_view_type === 'string' &&
    obj.video_view_type.toUpperCase().includes('REEL')
  ) {
    return true;
  }
  if (
    typeof obj.__typename === 'string' &&
    /(?:Reel|ShortFormVideo)/i.test(obj.__typename)
  ) {
    return true;
  }
  if (obj.short_form_video_context !== undefined && obj.short_form_video_context !== null) {
    return true;
  }
  if (
    isPlainRecord(obj.creation_story) &&
    obj.creation_story.short_form_video_context !== undefined &&
    obj.creation_story.short_form_video_context !== null
  ) {
    return true;
  }
  if (permalink && /\/reels?\//i.test(permalink)) {
    return true;
  }
  if (ctx.isReelContext) {
    return true;
  }
  if (isReelsPage) {
    return true;
  }
  return false;
}

const VIDEO_DELIVERY_SUBKEYS = new Set([
  'videoDeliveryLegacyFields',
  'videoDeliveryResponseFragment',
  'video_delivery_response',
  'videoDeliveryResponseResult',
]);

function extractVideoItem(
  obj: Record<string, unknown>,
  ctx: WalkContext,
  pageKey: string,
  pageName: string | undefined,
  discoveredAt: number,
  isReelsPage: boolean,
): MediaItem | null {
  const hdCandidates: Array<{ url: string; width?: number; height?: number }> = [];
  const sdCandidates: Array<{ url: string; width?: number; height?: number }> = [];
  const dashXmlList: string[] = [];

  const inspectDeliveryContainer = (container: Record<string, unknown>) => {
    for (const key of [
      'browser_native_hd_url',
      'playable_url_quality_hd',
      'hd_src_no_ratelimit',
      'hd_src',
    ]) {
      const url = cleanHttpUrl(container[key]);
      if (url) hdCandidates.push({ url });
    }
    for (const key of [
      'browser_native_sd_url',
      'playable_url',
      'sd_src_no_ratelimit',
      'sd_src',
    ]) {
      const url = cleanHttpUrl(container[key]);
      if (url) sdCandidates.push({ url });
    }

    collectProgressiveUrls(container.progressive_urls, hdCandidates, sdCandidates);
    collectDashXmlStrings(container.dash_manifest, dashXmlList);
    collectDashXmlStrings(container.dash_manifest_xml, dashXmlList);
    collectDashXmlStrings(container.dash_manifests, dashXmlList);
  };

  inspectDeliveryContainer(obj);

  if (isPlainRecord(obj.videoDeliveryLegacyFields)) {
    inspectDeliveryContainer(obj.videoDeliveryLegacyFields);
  }
  if (isPlainRecord(obj.videoDeliveryResponseFragment)) {
    inspectDeliveryContainer(obj.videoDeliveryResponseFragment);
    if (isPlainRecord(obj.videoDeliveryResponseFragment.videoDeliveryResponseResult)) {
      inspectDeliveryContainer(obj.videoDeliveryResponseFragment.videoDeliveryResponseResult);
    }
  }
  if (isPlainRecord(obj.video_delivery_response)) {
    inspectDeliveryContainer(obj.video_delivery_response);
  }

  let bestDash: DashParseResult | undefined;
  for (const xml of dashXmlList) {
    const parsed = parseDashManifestXml(xml);
    if (parsed.videoUrl || parsed.audioUrl) {
      if (
        !bestDash ||
        (parsed.videoWidth ?? 0) * (parsed.videoHeight ?? 0) >
          (bestDash.videoWidth ?? 0) * (bestDash.videoHeight ?? 0)
      ) {
        bestDash = parsed;
      }
    }
  }

  const hdEntry = hdCandidates[0];
  const sdEntry = sdCandidates[0];
  const hdUrl = hdEntry?.url;
  const sdUrl = sdEntry?.url;
  const dashVideoUrl = bestDash?.videoUrl;
  const dashAudioUrl = bestDash?.audioUrl;

  const primaryUrl = hdUrl || sdUrl || dashVideoUrl;
  if (!primaryUrl) {
    return null;
  }

  const creationStoryPermalink = isPlainRecord(obj.creation_story)
    ? extractPermalink(obj.creation_story)
    : undefined;
  const rawPermalink = extractPermalink(obj) ?? creationStoryPermalink ?? ctx.permalink;

  const isReel = isReelNode(obj, ctx, rawPermalink, isReelsPage);
  const type: MediaType = isReel ? 'reel' : 'video';

  const idFromUrlMatch = rawPermalink?.match(/\/(?:videos|reel|reels)\/(\d+)/i);
  const id =
    extractStringId(obj.id) ??
    extractStringId(obj.video_id) ??
    extractStringId(obj.videoId) ??
    idFromUrlMatch?.[1] ??
    `vid_${hashString(primaryUrl)}`;

  const permalink =
    rawPermalink ??
    (type === 'reel'
      ? `https://www.facebook.com/reel/${id}/`
      : `https://www.facebook.com/watch/?v=${id}`);

  // Determine dimensions and whether DASH muxing yields a higher quality or is needed
  const objWidth = parsePositiveInt(obj.original_width ?? obj.width);
  const objHeight = parsePositiveInt(obj.original_height ?? obj.height);
  const hdWidth = hdEntry?.width;
  const hdHeight = hdEntry?.height;

  const dashPixels = (bestDash?.videoWidth ?? 0) * (bestDash?.videoHeight ?? 0);
  const progressivePixels = (hdWidth ?? objWidth ?? 0) * (hdHeight ?? objHeight ?? 0);

  const hasDashPair = Boolean(dashVideoUrl && dashAudioUrl);
  const dashHasHigherRes =
    hasDashPair &&
    dashPixels > 0 &&
    (progressivePixels > 0
      ? dashPixels > progressivePixels
      : (bestDash?.videoHeight ?? 0) >= 1080);

  const needsMux = hasDashPair && (!hdUrl || dashHasHigherRes);

  const width = needsMux
    ? bestDash?.videoWidth ?? objWidth ?? hdWidth
    : objWidth ?? hdWidth ?? bestDash?.videoWidth;
  const height = needsMux
    ? bestDash?.videoHeight ?? objHeight ?? hdHeight
    : objHeight ?? hdHeight ?? bestDash?.videoHeight;

  // Thumbnail extraction
  const thumbCandidates: ImageCandidate[] = [];
  collectImageCandidates(obj.preferred_thumbnail, 2, thumbCandidates);
  if (isPlainRecord(obj.preferred_thumbnail)) {
    collectImageCandidates(obj.preferred_thumbnail.image, 2, thumbCandidates);
  }
  collectImageCandidates(obj.thumbnailImage, 2, thumbCandidates);
  collectImageCandidates(obj.first_frame_thumbnail, 1, thumbCandidates);
  collectImageCandidates(obj.poster_image, 1, thumbCandidates);
  collectImageCandidates(obj.image, 1, thumbCandidates);
  collectImageCandidates(obj.thumbnail_url, 0, thumbCandidates);
  thumbCandidates.sort((a, b) => scoreImageCandidate(b) - scoreImageCandidate(a));
  const thumbnailUrl = thumbCandidates[0]?.url;

  const durationMs = parsePositiveInt(obj.playable_duration_in_ms);
  const durationSec =
    durationMs !== undefined
      ? Math.round((durationMs / 1000) * 10) / 10
      : parsePositiveInt(obj.length_in_second ?? obj.duration_in_sec ?? obj.duration);

  const creationStory = isPlainRecord(obj.creation_story) ? obj.creation_story : undefined;
  const createdAt =
    extractCreatedAt(obj) ??
    (creationStory ? extractCreatedAt(creationStory) : undefined) ??
    ctx.createdAt;
  const caption =
    extractCaption(obj) ??
    (creationStory ? extractCaption(creationStory) : undefined) ??
    ctx.caption;
  const authorName =
    extractAuthorName(obj) ??
    (creationStory ? extractAuthorName(creationStory) : undefined) ??
    ctx.authorName;
  const albumName =
    extractAlbumName(obj) ??
    (creationStory ? extractAlbumName(creationStory) : undefined) ??
    ctx.albumName;
  const isStory =
    ctx.isStoryContext ||
    isStoryContainerOrNode(obj, rawPermalink) ||
    (creationStory ? isStoryContainerOrNode(creationStory, creationStoryPermalink) : false);

  return {
    id,
    type,
    pageKey,
    pageName,
    url: primaryUrl,
    thumbnailUrl,
    hdUrl,
    sdUrl,
    dashVideoUrl,
    dashAudioUrl,
    needsMux,
    width,
    height,
    durationSec,
    createdAt,
    discoveredAt,
    permalink,
    albumName,
    ...(isStory ? { isStory: true } : {}),
    caption,
    authorName,
    source: 'network',
  };
}

const NON_PHOTO_TYPENAMES = new Set([
  'User',
  'Page',
  'Group',
  'Sticker',
  'Emoji',
  'ProfilePicture',
  'Actor',
  'Story',
  'StoryBucket',
  'UnifiedStoryBucket',
  'StoryCard',
  'Album',
  'MediaSet',
  'PhotoAlbum',
  'PagePhotoAlbum',
  'Comment',
  'Video',
  'Reel',
  'ShortFormVideo',
  'XFBVideo',
  'Image',
]);

function isPhotoObject(obj: Record<string, unknown>, ctx?: WalkContext): boolean {
  const typename = typeof obj.__typename === 'string' ? obj.__typename : '';
  if (typename === 'Photo' || typename === 'AlbumPhoto' || typename === 'EntPhoto') {
    return true;
  }
  if (typename && NON_PHOTO_TYPENAMES.has(typename)) {
    return false;
  }
  if (obj.__isMedia === 'Photo') {
    return true;
  }
  if (obj.photo_image !== undefined || obj.viewer_image !== undefined) {
    return true;
  }
  // Generic media/node with image + explicit photo id/fbid or photo permalink
  const hasImageObj = isPlainRecord(obj.image) && Boolean(cleanHttpUrl(obj.image.uri ?? obj.image.url));
  if (!hasImageObj && !Array.isArray(obj.images)) {
    return false;
  }
  const hasId = Boolean(extractStringId(obj.fbid) ?? extractStringId(obj.id));
  const permalink = extractPermalink(obj);
  const looksLikePhotoLink = Boolean(permalink && /\/photo(?:\.php|\/|\?)/i.test(permalink));
  const looksLikeStoryPhoto = Boolean(
    ctx?.isStoryContext &&
      (isPlainRecord(obj.story_card) || (permalink && /\/stories\//i.test(permalink))),
  );
  return hasId && (looksLikePhotoLink || looksLikeStoryPhoto || typeof obj.accessibility_caption === 'string');
}

function extractPhotoItem(
  obj: Record<string, unknown>,
  ctx: WalkContext,
  pageKey: string,
  pageName: string | undefined,
  discoveredAt: number,
): MediaItem | null {
  const candidates: ImageCandidate[] = [];
  collectImageCandidates(obj.viewer_image, 3, candidates);
  collectImageCandidates(obj.photo_image, 2, candidates);
  collectImageCandidates(obj.full_image, 2, candidates);
  collectImageCandidates(obj.large_image, 2, candidates);
  collectImageCandidates(obj.images, 2, candidates);
  collectImageCandidates(obj.image, 1, candidates);
  collectImageCandidates(obj.thumbnailImage, 0, candidates);
  collectImageCandidates(obj.thumbnail, 0, candidates);

  if (candidates.length === 0) return null;

  const sorted = candidates.slice().sort((a, b) => scoreImageCandidate(b) - scoreImageCandidate(a));
  const best = sorted[0];

  // Skip tiny UI sprites/avatars when __typename wasn't explicitly Photo
  const isExplicitPhoto = obj.__typename === 'Photo' || obj.__isMedia === 'Photo';
  if (
    !isExplicitPhoto &&
    best.width !== undefined &&
    best.height !== undefined &&
    best.width < 120 &&
    best.height < 120
  ) {
    return null;
  }

  // Pick a thumbnail distinct from best: prefer explicit thumbnail/image fields, then thumbnail-patterned URLs
  const thumbCandidate =
    sorted.find((c) => c.url !== best.url && c.tier === 0) ??
    sorted.find((c) => c.url !== best.url && c.tier === 1) ??
    sorted.find((c) => c.url !== best.url && isThumbnailUrlPattern(c.url)) ??
    sorted.slice().reverse().find((c) => c.url !== best.url) ??
    (sorted.length === 1 && isThumbnailUrlPattern(best.url) ? best : undefined);

  const rawPermalink = extractPermalink(obj) ?? ctx.permalink;
  const fbidMatch = rawPermalink?.match(/[?&]fbid=(\d+)/i);
  const id =
    extractStringId(obj.fbid) ??
    extractStringId(obj.id) ??
    fbidMatch?.[1] ??
    `photo_${hashString(best.url)}`;

  const permalink = rawPermalink ?? `https://www.facebook.com/photo/?fbid=${id}`;
  const albumName = extractAlbumName(obj) ?? ctx.albumName;
  const isStory = ctx.isStoryContext || isStoryContainerOrNode(obj, rawPermalink);

  return {
    id,
    type: 'photo',
    pageKey,
    pageName,
    url: best.url,
    hdUrl: best.url,
    thumbnailUrl: thumbCandidate?.url,
    width: best.width ?? parsePositiveInt(obj.width),
    height: best.height ?? parsePositiveInt(obj.height),
    createdAt: extractCreatedAt(obj) ?? ctx.createdAt,
    discoveredAt,
    permalink,
    albumName,
    ...(isStory ? { isStory: true } : {}),
    caption: extractCaption(obj) ?? ctx.caption,
    authorName: extractAuthorName(obj) ?? ctx.authorName,
    source: 'network',
  };
}

const STORY_SUBTREE_KEYS = new Set([
  'story_bucket',
  'story_buckets',
  'story_card',
  'story_cards',
  'unified_stories',
  'unified_stories_with_seen_state',
  'story_media',
]);

function buildChildContext(obj: Record<string, unknown>, parent: WalkContext): WalkContext {
  const createdAt = extractCreatedAt(obj) ?? parent.createdAt;
  const caption = extractCaption(obj) ?? parent.caption;
  const authorName = extractAuthorName(obj) ?? parent.authorName;
  const permalink = extractPermalink(obj) ?? parent.permalink;
  const albumName = extractAlbumName(obj) ?? parent.albumName;
  const isReelContext =
    parent.isReelContext ||
    obj.is_reel === true ||
    obj.short_form_video_context !== undefined ||
    (typeof obj.video_view_type === 'string' && obj.video_view_type.toUpperCase().includes('REEL')) ||
    (typeof permalink === 'string' && /\/reels?\//i.test(permalink));
  const isStoryContext =
    parent.isStoryContext || isStoryContainerOrNode(obj, permalink);

  if (
    createdAt === parent.createdAt &&
    caption === parent.caption &&
    authorName === parent.authorName &&
    permalink === parent.permalink &&
    albumName === parent.albumName &&
    isReelContext === parent.isReelContext &&
    isStoryContext === parent.isStoryContext
  ) {
    return parent;
  }

  return {
    createdAt,
    caption,
    authorName,
    permalink,
    albumName,
    isReelContext,
    isStoryContext,
  };
}

function dedupeNetworkItems(items: MediaItem[]): MediaItem[] {
  const map = new Map<string, MediaItem>();

  for (const next of items) {
    const key = `${next.type}:${next.id}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, next);
      continue;
    }

    const bestHdUrl = next.hdUrl || prev.hdUrl;
    const bestUrl = bestHdUrl || prev.url || next.url;
    const bestWidth = Math.max(prev.width ?? 0, next.width ?? 0) || undefined;
    const bestHeight = Math.max(prev.height ?? 0, next.height ?? 0) || undefined;

    // Prefer non-thumbnail URL when one item only had a grid thumbnail and another had full-res
    const prevIsThumb = isThumbnailUrlPattern(prev.url);
    const nextIsThumb = isThumbnailUrlPattern(next.url);
    const resolvedUrl =
      bestHdUrl && !isThumbnailUrlPattern(bestHdUrl)
        ? bestHdUrl
        : !nextIsThumb && prevIsThumb
          ? next.url
          : !prevIsThumb && nextIsThumb
            ? prev.url
            : bestUrl;

    const dashVideoUrl = next.dashVideoUrl || prev.dashVideoUrl;
    const dashAudioUrl = next.dashAudioUrl || prev.dashAudioUrl;

    map.set(key, {
      ...prev,
      ...next,
      url: resolvedUrl,
      hdUrl: bestHdUrl,
      sdUrl: next.sdUrl || prev.sdUrl,
      thumbnailUrl: next.thumbnailUrl || prev.thumbnailUrl,
      dashVideoUrl,
      dashAudioUrl,
      needsMux: Boolean(
        next.needsMux ||
          prev.needsMux ||
          (dashVideoUrl && dashAudioUrl && !bestHdUrl),
      ),
      width: bestWidth,
      height: bestHeight,
      durationSec: next.durationSec ?? prev.durationSec,
      createdAt: prev.createdAt ?? next.createdAt,
      discoveredAt: Math.min(prev.discoveredAt, next.discoveredAt),
      permalink: next.permalink || prev.permalink,
      albumName: next.albumName || prev.albumName,
      ...(prev.isStory || next.isStory ? { isStory: true } : {}),
      caption: next.caption || prev.caption,
      authorName: next.authorName || prev.authorName,
      pageName: next.pageName || prev.pageName,
      source: 'network',
    });
  }

  return Array.from(map.values());
}

/**
 * Recursively walks a Facebook GraphQL or SSR hydration payload (with depth/cycle guards)
 * and extracts normalized, deduplicated `MediaItem[]`.
 */
export function extractMediaFromPayload(
  payload: unknown,
  options: ExtractOptions,
): MediaItem[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const discoveredAt = options.discoveredAt ?? Date.now();
  const pageCtx = detectFacebookPageContext(options.pageUrl);
  const pageKey = options.pageKey || pageCtx.pageKey;
  const pageName = options.pageName || (pageCtx.pageName !== pageCtx.pageKey ? pageCtx.pageName : undefined);
  const isReelsPage =
    pageCtx.tabType === 'reels' || /\/reels?(?:\/|$|\?)/i.test(options.pageUrl);
  const isStoriesPage =
    pageCtx.tabType === 'stories' || /\/stories(?:\/|$|\?)/i.test(options.pageUrl);

  const collected: MediaItem[] = [];
  const ancestors = new Set<object>();
  let visitedCount = 0;

  function walk(node: unknown, ctx: WalkContext, depth: number): void {
    if (depth > MAX_WALK_DEPTH || visitedCount >= MAX_WALK_NODES) return;
    if (node === null || typeof node !== 'object') return;
    if (ancestors.has(node)) return;

    visitedCount += 1;
    ancestors.add(node);

    try {
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          walk(node[i], ctx, depth + 1);
        }
        return;
      }

      const obj = node as Record<string, unknown>;
      const childCtx = buildChildContext(obj, ctx);

      let skipDeliveryChildren = false;
      if (isVideoObject(obj)) {
        const videoItem = extractVideoItem(
          obj,
          childCtx,
          pageKey,
          pageName,
          discoveredAt,
          isReelsPage,
        );
        if (videoItem) {
          collected.push(videoItem);
          skipDeliveryChildren = true;
        }
      } else if (isPhotoObject(obj, childCtx)) {
        const photoItem = extractPhotoItem(
          obj,
          childCtx,
          pageKey,
          pageName,
          discoveredAt,
        );
        if (photoItem) {
          collected.push(photoItem);
        }
      }

      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (skipDeliveryChildren && VIDEO_DELIVERY_SUBKEYS.has(key)) {
          continue;
        }
        const val = obj[key];
        if (val !== null && typeof val === 'object') {
          const nextCtx =
            STORY_SUBTREE_KEYS.has(key) && !childCtx.isStoryContext
              ? { ...childCtx, isStoryContext: true }
              : childCtx;
          walk(val, nextCtx, depth + 1);
        }
      }
    } finally {
      ancestors.delete(node);
    }
  }

  walk(payload, isStoriesPage ? { isStoryContext: true } : {}, 0);
  return dedupeNetworkItems(collected);
}

/**
 * Scans `<script type="application/json">` and `<script data-sjs>` tags in a Document
 * (handling `for (;;);`, `RelayPrefetchedStreamCache`, and `ScheduledServerJS` JSON payloads)
 * and extracts all initial SSR-hydrated photos, videos, and reels.
 */
export function parseHydrationScripts(
  doc: Document,
  pageUrl: string,
  discoveredAt: number = Date.now(),
): MediaItem[] {
  const scripts = doc.querySelectorAll('script[type="application/json"], script[data-sjs]');
  if (!scripts.length) return [];

  const pageCtx = detectFacebookPageContext(pageUrl, doc.title);
  const options: ExtractOptions = {
    pageUrl,
    pageKey: pageCtx.pageKey,
    pageName: pageCtx.pageName !== pageCtx.pageKey ? pageCtx.pageName : undefined,
    discoveredAt,
  };

  const seenElements = new Set<Element>();
  const allItems: MediaItem[] = [];

  for (const script of Array.from(scripts)) {
    if (seenElements.has(script)) continue;
    seenElements.add(script);

    const content = script.textContent;
    if (!content || content.length < 20) continue;

    // Quick pre-filter to skip unrelated JSON config scripts without media hints
    const mightContainMedia =
      content.includes('uri') ||
      content.includes('playable_url') ||
      content.includes('browser_native') ||
      content.includes('dash_manifest') ||
      content.includes('videoDelivery') ||
      content.includes('hd_src') ||
      content.includes('sd_src') ||
      content.includes('photo_image') ||
      content.includes('viewer_image') ||
      content.includes('"image"') ||
      content.includes('"images"') ||
      content.includes('Photo') ||
      content.includes('Video') ||
      content.includes('Album') ||
      content.includes('MediaSet') ||
      content.includes('StoryBucket') ||
      content.includes('story_bucket') ||
      content.includes('story_card') ||
      content.includes('RelayPrefetchedStreamCache') ||
      content.includes('ScheduledServerJS');

    if (!mightContainMedia) continue;

    const payloads = parseGraphQLResponseText(content);
    for (const payload of payloads) {
      const extracted = extractMediaFromPayload(payload, options);
      if (extracted.length > 0) {
        allItems.push(...extracted);
      }
    }
  }

  return dedupeNetworkItems(allItems);
}
