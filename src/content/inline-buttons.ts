import { t } from '@shared/i18n';
import type {
  LanguageCode,
  MediaItem,
  MediaType,
  PageContext,
  RuntimeMessage,
  RuntimeResponse,
} from '@shared/types';

const STYLE_ELEMENT_ID = 'fb-bd-inline-styles';
const ATTACHED_ATTR = 'data-fb-bd-attached';
const CAROUSEL_ATTR = 'data-fb-bd-carousel-btn';
const CAROUSEL_ATTACHED_ATTR = 'data-fb-bd-carousel-attached';
const AUDIO_ATTR = 'data-fb-bd-audio-btn';
const BUTTON_CLASS = 'fb-bd-inline-btn';

const FBID_QUERY_RE = /[?&](?:fbid|v|story_fbid)=(\d{5,})/;
const PHOTOS_PATH_ID_RE = /\/photos\/(?:[^/]+\/)?(\d{5,})(?:\/|\?|$)/;
const REEL_PATH_ID_RE = /\/reels?\/(\d{5,})(?:\/|\?|$)/;
const VIDEOS_PATH_ID_RE = /\/videos\/(?:[^/]+\/)?(\d{5,})(?:\/|\?|$)/;
const IG_SHORTCODE_RE = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})(?:\/|\?|$)/;
const TIKTOK_ID_RE = /\/(?:video|photo)\/(\d{6,})/;
const TINY_THUMB_URL_RE = /(?:[/_][sp](?:24|32|40|48|50|60|64|72|80|96|100|112|120|150)x\d+|emoji\.php|\/images\/emoji)/i;
const ALLOWED_MEDIA_IMG_HOSTS = [
  'fbcdn.net',
  'cdninstagram.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokv.com',
  'ibytedtos.com',
  'muscdn.com',
];

export function hashFallbackId(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `dom_${(hash >>> 0).toString(36)}`;
}

export function extractPhotoIdFromUrl(urlStr?: string | null): string | null {
  if (!urlStr) return null;
  const queryMatch = FBID_QUERY_RE.exec(urlStr);
  if (queryMatch) return queryMatch[1];
  const pathMatch = PHOTOS_PATH_ID_RE.exec(urlStr);
  if (pathMatch) return pathMatch[1];
  return null;
}

export function extractVideoIdFromUrl(urlStr?: string | null): string | null {
  if (!urlStr) return null;
  const reelMatch = REEL_PATH_ID_RE.exec(urlStr);
  if (reelMatch) return reelMatch[1];
  const videoMatch = VIDEOS_PATH_ID_RE.exec(urlStr);
  if (videoMatch) return videoMatch[1];
  const queryMatch = /[?&]v=(\d{5,})/.exec(urlStr);
  if (queryMatch) return queryMatch[1];
  return null;
}

export function extractIgShortcodeFromUrl(urlStr?: string | null): string | null {
  if (!urlStr) return null;
  const match = IG_SHORTCODE_RE.exec(urlStr);
  return match ? match[1] : null;
}

export function extractTikTokIdFromUrl(urlStr?: string | null): string | null {
  if (!urlStr) return null;
  const match = TIKTOK_ID_RE.exec(urlStr);
  return match ? match[1] : null;
}

export function isLikelyAvatarOrIcon(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src || '';
  const lowerSrc = src.toLowerCase();
  if (!src || !ALLOWED_MEDIA_IMG_HOSTS.some((host) => lowerSrc.includes(host))) {
    return true;
  }
  if (TINY_THUMB_URL_RE.test(src)) return true;

  const alt = (img.alt || '').toLowerCase();
  if (alt.includes('profile picture')) return true;
  if (img.closest('[data-e2e*="avatar" i]')) return true;

  const w = img.naturalWidth || img.clientWidth || 0;
  const h = img.naturalHeight || img.clientHeight || 0;
  if (w > 0 && w < 140) return true;
  if (h > 0 && h < 140) return true;

  return false;
}

function getDownloadSvg(): string {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
}

function getCheckSvg(): string {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
}

function getSpinnerSvg(): string {
  return `<svg class="fb-bd-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
}

function getMusicSvg(): string {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
}

function ensureInlineStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .${BUTTON_CLASS} {
      position: absolute;
      z-index: 9999;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 11px;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      background: rgba(15, 23, 42, 0.82);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 600;
      line-height: 1;
      letter-spacing: 0.01em;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      transition: transform 0.14s ease, background-color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
      user-select: none;
      pointer-events: auto;
    }
    .${BUTTON_CLASS}:hover {
      background: rgba(37, 99, 235, 0.92);
      border-color: rgba(147, 197, 253, 0.65);
      transform: translateY(-1px);
    }
    .${BUTTON_CLASS}:active {
      transform: scale(0.97);
    }
    .${BUTTON_CLASS}[data-variant="photo"] {
      bottom: 16px;
      right: 16px;
    }
    .${BUTTON_CLASS}[data-variant="video"] {
      top: 12px;
      right: 12px;
    }
    .${BUTTON_CLASS}[data-variant="carousel"],
    .${BUTTON_CLASS}[${CAROUSEL_ATTR}="1"] {
      top: 12px;
      left: 12px;
      bottom: auto;
      right: auto;
    }
    .${BUTTON_CLASS}[data-variant="audio"],
    .${BUTTON_CLASS}[${AUDIO_ATTR}="1"] {
      top: 12px;
      right: 122px;
      padding: 6px 9px;
      background: rgba(15, 23, 42, 0.86);
      border-color: rgba(244, 63, 94, 0.45);
    }
    .${BUTTON_CLASS}[data-variant="audio"][data-audio-anchor="photo"],
    .${BUTTON_CLASS}[${AUDIO_ATTR}="1"][data-audio-anchor="photo"] {
      top: auto;
      bottom: 16px;
      right: 122px;
    }
    .${BUTTON_CLASS}[data-variant="audio"]:hover,
    .${BUTTON_CLASS}[${AUDIO_ATTR}="1"]:hover {
      background: rgba(225, 29, 72, 0.92);
      border-color: rgba(253, 164, 175, 0.7);
    }
    .${BUTTON_CLASS}[data-state="busy"] {
      background: rgba(37, 99, 235, 0.9);
      cursor: wait;
    }
    .${BUTTON_CLASS}[data-state="done"] {
      background: rgba(22, 163, 74, 0.92);
      border-color: rgba(134, 239, 172, 0.6);
    }
    .${BUTTON_CLASS}[data-state="error"] {
      background: rgba(220, 38, 38, 0.92);
      border-color: rgba(252, 165, 165, 0.6);
    }
    @keyframes fb-bd-rotate {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .${BUTTON_CLASS} .fb-bd-spin {
      animation: fb-bd-rotate 0.85s linear infinite;
    }
  `;

  const target = document.head || document.documentElement;
  target?.appendChild(style);
}

export interface MediaLookupQuery {
  id?: string | null;
  shortcode?: string | null;
  url?: string | null;
  posterUrl?: string | null;
  type?: MediaType;
}

export interface InlineButtonManagerOptions {
  getLanguage: () => LanguageCode;
  getPageContext: () => PageContext;
  lookupMediaItem: (query: MediaLookupQuery) => MediaItem | null;
  lookupCarouselSlides?: (shortcode: string) => MediaItem[];
  lookupTikTokAudioItem?: (shortcode: string) => MediaItem | null;
  resolveInstagramShortcode?: (
    shortcode: string,
    preferredType?: MediaType,
  ) => Promise<MediaItem | null>;
  resolveInstagramShortcodeAll?: (shortcode: string) => Promise<MediaItem[]>;
  resolveTikTokShortcodeAll?: (shortcode: string) => Promise<MediaItem[]>;
  sendDownloadSingle: (
    item: MediaItem,
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;
  sendEnqueueDownloads?: (
    items: MediaItem[],
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;
}

interface CreateButtonOptions {
  isCarousel?: boolean;
  carouselCount?: number;
  isAudio?: boolean;
  audioAnchor?: 'video' | 'photo';
  shortcode?: string | null;
}

/**
 * Attaches unobtrusive quick-download buttons on Facebook, Instagram, and TikTok Photo viewers,
 * Stories viewers, multi-slide Carousels, companion Audio tracks, and Reels / Video players via a throttled MutationObserver.
 */
export class InlineButtonManager {
  private readonly getLanguage: () => LanguageCode;
  private readonly getPageContext: () => PageContext;
  private readonly lookupMediaItem: (
    query: MediaLookupQuery,
  ) => MediaItem | null;
  private readonly lookupCarouselSlides?: (shortcode: string) => MediaItem[];
  private readonly lookupTikTokAudioItem?: (shortcode: string) => MediaItem | null;
  private readonly resolveInstagramShortcode?: (
    shortcode: string,
    preferredType?: MediaType,
  ) => Promise<MediaItem | null>;
  private readonly resolveInstagramShortcodeAll?: (
    shortcode: string,
  ) => Promise<MediaItem[]>;
  private readonly resolveTikTokShortcodeAll?: (
    shortcode: string,
  ) => Promise<MediaItem[]>;
  private readonly sendDownloadSingle: (
    item: MediaItem,
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;
  private readonly sendEnqueueDownloads?: (
    items: MediaItem[],
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;

  private observer: MutationObserver | null = null;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;
  private started = false;

  constructor(options: InlineButtonManagerOptions) {
    this.getLanguage = options.getLanguage;
    this.getPageContext = options.getPageContext;
    this.lookupMediaItem = options.lookupMediaItem;
    this.lookupCarouselSlides = options.lookupCarouselSlides;
    this.lookupTikTokAudioItem = options.lookupTikTokAudioItem;
    this.resolveInstagramShortcode = options.resolveInstagramShortcode;
    this.resolveInstagramShortcodeAll = options.resolveInstagramShortcodeAll;
    this.resolveTikTokShortcodeAll = options.resolveTikTokShortcodeAll;
    this.sendDownloadSingle = options.sendDownloadSingle;
    this.sendEnqueueDownloads = options.sendEnqueueDownloads;
  }

  start(): void {
    if (this.started || typeof document === 'undefined') return;
    this.started = true;
    ensureInlineStyles();
    this.scanAndAttach();

    const root = document.body || document.documentElement;
    if (!root || typeof MutationObserver === 'undefined') return;

    this.observer = new MutationObserver(() => {
      this.scheduleScan();
    });
    this.observer.observe(root, { childList: true, subtree: true });
  }

  refreshLabels(): void {
    if (typeof document === 'undefined') return;
    const lang = this.getLanguage();
    const buttons = document.querySelectorAll<HTMLButtonElement>(
      `.${BUTTON_CLASS}`,
    );
    for (const btn of buttons) {
      if (!btn.dataset.state || btn.dataset.state === 'idle') {
        const labelText = this.getIdleLabelForButton(btn, lang);
        const labelEl = btn.querySelector('.fb-bd-label');
        if (labelEl) {
          labelEl.textContent = labelText;
        }
        btn.title = labelText;
        btn.setAttribute('aria-label', labelText);
      }
    }
  }

  scheduleScan(): void {
    if (this.scanTimer !== null) return;
    this.scanTimer = setTimeout(() => {
      this.scanTimer = null;
      this.scanAndAttach();
    }, 300);
  }

  scanAndAttach(): void {
    if (typeof document === 'undefined') return;
    ensureInlineStyles();
    this.attachPhotoViewerButtons();
    this.attachVideoAndReelButtons();
    this.attachCarouselButtons();
    this.attachTikTokAudioButtons();
  }

  destroy(): void {
    this.started = false;
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.scanTimer !== null) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
  }

  private isStoryContext(): boolean {
    const ctx = this.getPageContext();
    const pathname =
      typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
    return ctx.tabType === 'stories' || pathname.startsWith('/stories');
  }

  private getCarouselIdleLabel(lang: LanguageCode, count?: number): string {
    if (count && count > 1) {
      return t(lang, 'inlineDownloadAllSlides', { count });
    }
    return lang === 'vi' ? 'Cả bài' : 'All';
  }

  private getIdleLabelForButton(
    btn: HTMLButtonElement,
    lang: LanguageCode,
  ): string {
    if (btn.getAttribute(CAROUSEL_ATTR) === '1') {
      const parsed = Number(btn.dataset.carouselCount || '0');
      return this.getCarouselIdleLabel(
        lang,
        Number.isFinite(parsed) && parsed > 1 ? parsed : undefined,
      );
    }
    if (btn.getAttribute(AUDIO_ATTR) === '1') {
      return t(lang, 'inlineDownloadAudio');
    }
    return t(lang, 'inlineDownload');
  }

  private findTikTokShortcode(el: HTMLElement): string | null {
    const dataVideoId =
      el.getAttribute('data-video-id') ||
      el.closest('[data-video-id]')?.getAttribute('data-video-id');
    if (dataVideoId && /^\d{6,}$/.test(dataVideoId)) {
      return dataVideoId;
    }

    const innerLink = el.querySelector<HTMLAnchorElement>(
      'a[href*="/video/"], a[href*="/photo/"]',
    );
    const fromInner = extractTikTokIdFromUrl(innerLink?.href);
    if (fromInner) return fromInner;

    const closestLink = el.closest<HTMLAnchorElement>(
      'a[href*="/video/"], a[href*="/photo/"]',
    );
    const fromClosest = extractTikTokIdFromUrl(closestLink?.href);
    if (fromClosest) return fromClosest;

    let current: HTMLElement | null = el;
    while (current) {
      const postCard: HTMLElement | null = current.closest<HTMLElement>(
        '[data-e2e="browse-video"], [data-e2e="feed-video"], [data-e2e="detail-photo"], [data-e2e="user-post-item"], article, div[role="dialog"], div[class*="DivItemContainer" i], div[class*="DivContentContainer" i]',
      );
      if (!postCard) break;
      const cardLink = postCard.querySelector<HTMLAnchorElement>(
        'a[href*="/video/"], a[href*="/photo/"]',
      );
      const fromCard = extractTikTokIdFromUrl(cardLink?.href);
      if (fromCard) return fromCard;
      current = postCard.parentElement;
    }

    return extractTikTokIdFromUrl(
      typeof window !== 'undefined' ? window.location.href : null,
    );
  }

  private attachPhotoViewerButtons(): void {
    const ctx = this.getPageContext();
    const pathname =
      typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
    const isStoryRoute = this.isStoryContext();

    if (ctx.platform === 'tiktok') {
      const isPhotoRoute = pathname.includes('/photo/');
      const selector = isPhotoRoute
        ? '[data-e2e="detail-photo"] img, [data-e2e="browse-video"] img, [data-e2e="feed-video"] img, div[class*="DivPhotoContainer" i] img, main img, article img, div[role="dialog"] img'
        : '[data-e2e="detail-photo"] img, [data-e2e="browse-video"] img, [data-e2e="feed-video"] img, div[class*="DivPhotoContainer" i] img';
      const ttImgs = document.querySelectorAll<HTMLImageElement>(selector);
      const seenImgs = new Set<HTMLImageElement>();
      for (const img of ttImgs) {
        if (seenImgs.has(img)) continue;
        seenImgs.add(img);
        if (img.closest('header, nav, [role="navigation"], [aria-hidden="true"]')) {
          continue;
        }
        if (img.parentElement?.querySelector('video')) continue;
        const playerCard = img.closest<HTMLElement>(
          '[data-e2e="feed-video"], [data-e2e="browse-video"]',
        );
        if (playerCard?.querySelector('video')) continue;
        const enclosingLink = img.closest<HTMLAnchorElement>('a[href]');
        if (
          enclosingLink?.href.includes('/video/') &&
          !img.closest('[data-e2e="detail-photo"]')
        ) {
          continue;
        }
        this.tryAttachPhotoButton(img);
      }
      return;
    }

    if (ctx.platform === 'instagram') {
      const igImgs = document.querySelectorAll<HTMLImageElement>(
        isStoryRoute
          ? 'img[src*="cdninstagram.com"], img[src*="fbcdn.net"]'
          : 'article img[src*="cdninstagram.com"], article img[src*="fbcdn.net"], div[role="dialog"] img[src*="cdninstagram.com"], div[role="dialog"] img[src*="fbcdn.net"], main img[src*="cdninstagram.com"], main img[src*="fbcdn.net"]',
      );
      const isSinglePostRoute =
        pathname.startsWith('/p/') || pathname.startsWith('/reel') || isStoryRoute;
      for (const img of igImgs) {
        if (isStoryRoute) {
          if (img.closest('header, nav, [role="navigation"], [aria-hidden="true"]')) {
            continue;
          }
          const rect = img.getBoundingClientRect?.();
          if (rect && rect.width > 0 && rect.width < 180) {
            continue;
          }
        }
        // Avoid cluttering profile grid tiles unless inside <article>, lightbox <dialog>, or single post / story view
        const inArticleOrDialog = Boolean(
          img.closest('article, div[role="dialog"]'),
        );
        if (!inArticleOrDialog && !isSinglePostRoute) continue;
        // Skip thumbnail previews that contain a <video> sibling (videos get their own button)
        if (img.parentElement?.querySelector('video')) continue;
        this.tryAttachPhotoButton(img);
      }
      return;
    }

    const isPhotoRoute =
      pathname.startsWith('/photo') || pathname.includes('/photos/');

    // Lightbox dialogs
    const dialogImgs = document.querySelectorAll<HTMLImageElement>(
      'div[role="dialog"] img[src*="fbcdn.net"]',
    );
    for (const img of dialogImgs) {
      this.tryAttachPhotoButton(img);
    }

    // Standalone /photo/ viewer
    if (isPhotoRoute) {
      const mainImgs = document.querySelectorAll<HTMLImageElement>(
        'div[role="main"] img[src*="fbcdn.net"], img[data-visualcompletion="media-vc-image"][src*="fbcdn.net"]',
      );
      for (const img of mainImgs) {
        this.tryAttachPhotoButton(img);
      }
    }

    // Facebook Stories viewer (/stories/...)
    if (isStoryRoute) {
      const storyImgs = document.querySelectorAll<HTMLImageElement>(
        'div[role="main"] img[src*="fbcdn.net"], [data-pagelet*="Stories" i] img[src*="fbcdn.net"], section img[src*="fbcdn.net"], img[src*="fbcdn.net"]',
      );
      for (const img of storyImgs) {
        if (img.closest('header, nav, [role="navigation"], [aria-hidden="true"]')) {
          continue;
        }
        if (img.parentElement?.querySelector('video')) continue;
        const rect = img.getBoundingClientRect?.();
        if (rect && rect.width > 0 && rect.width < 180) {
          continue;
        }
        this.tryAttachPhotoButton(img);
      }
    }
  }

  private tryAttachPhotoButton(img: HTMLImageElement): void {
    if (isLikelyAvatarOrIcon(img)) return;
    const container = img.parentElement;
    if (!container) return;
    if (
      container.getAttribute(ATTACHED_ATTR) === '1' ||
      container.querySelector(
        `:scope > .${BUTTON_CLASS}:not([${CAROUSEL_ATTR}="1"]):not([${AUDIO_ATTR}="1"])`,
      )
    ) {
      return;
    }

    this.prepareContainerPosition(container);
    container.setAttribute(ATTACHED_ATTR, '1');

    const btn = this.createButton('photo', async () => {
      const ctx = this.getPageContext();
      let item = this.resolvePhotoItem(img);
      if (
        ctx.platform === 'tiktok' &&
        (!item || item.source === 'dom') &&
        this.resolveTikTokShortcodeAll
      ) {
        const shortcode = this.findTikTokShortcode(img);
        if (shortcode) {
          const resolved = await this.resolveTikTokShortcodeAll(shortcode);
          const src = img.currentSrc || img.src || '';
          const matchedPhoto =
            resolved.find(
              (i) =>
                i.type === 'photo' &&
                (i.url === src || i.hdUrl === src || i.thumbnailUrl === src),
            ) ||
            resolved.find((i) => i.type === 'photo') ||
            null;
          if (matchedPhoto) {
            item = matchedPhoto;
          }
          const audioItem = resolved.find((i) => i.type === 'audio');
          if (audioItem) {
            this.tryAttachTikTokAudioButton(container, shortcode, 'photo', audioItem);
          }
        }
      }
      if (!item) return false;
      const resp = await this.sendDownloadSingle(item, this.getPageContext());
      return Boolean(resp?.ok);
    });

    container.appendChild(btn);
  }

  private attachVideoAndReelButtons(): void {
    const ctx = this.getPageContext();
    const seenContainers = new Set<HTMLElement>();

    const videoIdNodes = document.querySelectorAll<HTMLElement>(
      'div[data-video-id]',
    );
    for (const node of videoIdNodes) {
      seenContainers.add(node);
      this.tryAttachVideoButton(node, node.querySelector('video'));
    }

    if (ctx.platform === 'tiktok') {
      const ttWrappers = document.querySelectorAll<HTMLElement>(
        'div[class*="DivVideoWrapper"], [data-e2e="browse-video"], [data-e2e="feed-video"]',
      );
      for (const node of ttWrappers) {
        if (seenContainers.has(node)) continue;
        const hasInnerWrapper =
          !node.matches('div[class*="DivVideoWrapper"]') &&
          Boolean(node.querySelector('div[class*="DivVideoWrapper"]'));
        if (hasInnerWrapper) continue;
        const video = node.querySelector('video');
        if (
          !video &&
          node.querySelector('[data-e2e="detail-photo"], img')
        ) {
          continue;
        }
        seenContainers.add(node);
        this.tryAttachVideoButton(node, video);
      }
    }

    const videos = document.querySelectorAll<HTMLVideoElement>('video');
    for (const video of videos) {
      const container = this.findVideoContainer(video);
      if (!container || seenContainers.has(container)) continue;
      seenContainers.add(container);
      this.tryAttachVideoButton(container, video);
    }
  }

  private findVideoContainer(video: HTMLVideoElement): HTMLElement | null {
    const explicit = video.closest<HTMLElement>('div[data-video-id]');
    if (explicit) return explicit;

    if (this.getPageContext().platform === 'tiktok') {
      const ttContainer = video.closest<HTMLElement>(
        'div[class*="DivVideoWrapper"], [data-e2e="browse-video"], [data-e2e="feed-video"]',
      );
      if (ttContainer) return ttContainer;
    }

    let current: HTMLElement | null = video.parentElement;
    for (let depth = 0; depth < 4 && current; depth += 1) {
      const tag = current.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html') break;
      if (current.getAttribute('role') === 'main') break;
      const w = current.clientWidth;
      const h = current.clientHeight;
      if ((w === 0 && h === 0) || (w >= 160 && h >= 120)) {
        return current;
      }
      current = current.parentElement;
    }
    return video.parentElement;
  }

  private tryAttachVideoButton(
    container: HTMLElement,
    video: HTMLVideoElement | null,
  ): void {
    if (
      container.getAttribute(ATTACHED_ATTR) === '1' ||
      container.querySelector(`[${ATTACHED_ATTR}="1"]`) ||
      container.closest(`[${ATTACHED_ATTR}="1"]`) ||
      container.querySelector(
        `:scope > .${BUTTON_CLASS}:not([${CAROUSEL_ATTR}="1"]):not([${AUDIO_ATTR}="1"])`,
      )
    ) {
      return;
    }
    if (container.closest(`.${BUTTON_CLASS}`)) return;
    if (this.isStoryContext() && container.closest('[aria-hidden="true"]')) return;

    this.prepareContainerPosition(container);
    container.setAttribute(ATTACHED_ATTR, '1');

    const btn = this.createButton('video', async () => {
      const ctx = this.getPageContext();
      let item = this.resolveVideoItem(container, video);
      if (!item && ctx.platform === 'instagram' && this.resolveInstagramShortcode) {
        const href = typeof window !== 'undefined' ? window.location.href : '';
        const linkEl =
          container.querySelector<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"]') ||
          container.closest<HTMLAnchorElement>('a[href]') ||
          container.closest('article, div[role="dialog"]')?.querySelector<HTMLAnchorElement>(
            'a[href*="/reel/"], a[href*="/p/"]',
          );
        const shortcode = extractIgShortcodeFromUrl(linkEl?.href) || extractIgShortcodeFromUrl(href);
        if (shortcode) {
          const isReel =
            href.includes('/reel') ||
            Boolean(linkEl?.href.includes('/reel')) ||
            ctx.tabType === 'reels';
          item = await this.resolveInstagramShortcode(shortcode, isReel ? 'reel' : 'video');
        }
      } else if (
        (!item || item.source === 'dom') &&
        ctx.platform === 'tiktok' &&
        this.resolveTikTokShortcodeAll
      ) {
        const shortcode = this.findTikTokShortcode(container);
        if (shortcode) {
          const resolved = await this.resolveTikTokShortcodeAll(shortcode);
          const resolvedPrimary =
            resolved.find((i) => i.type === 'video' || i.type === 'reel') ||
            resolved.find((i) => i.type === 'photo') ||
            null;
          if (resolvedPrimary) {
            item = resolvedPrimary;
          }
          const audioItem = resolved.find((i) => i.type === 'audio');
          if (audioItem) {
            this.tryAttachTikTokAudioButton(container, shortcode, 'video', audioItem);
          }
        }
      }
      if (!item) return false;
      const resp = await this.sendDownloadSingle(item, this.getPageContext());
      return Boolean(resp?.ok);
    });

    container.appendChild(btn);
  }

  private attachCarouselButtons(): void {
    const ctx = this.getPageContext();
    if (ctx.platform === 'tiktok') {
      this.attachTikTokCarouselButtons();
      return;
    }
    if (ctx.platform !== 'instagram') return;

    const pathname =
      typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
    const postContainers = new Set<HTMLElement>(
      document.querySelectorAll<HTMLElement>('article, div[role="dialog"]'),
    );
    if (pathname.startsWith('/p/')) {
      const mainEl = document.querySelector<HTMLElement>('main');
      if (mainEl && !mainEl.querySelector('article, div[role="dialog"]')) {
        postContainers.add(mainEl);
      }
    }

    for (const postEl of postContainers) {
      const linkEl = postEl.querySelector<HTMLAnchorElement>(
        'a[href*="/p/"], a[href*="/reel/"]',
      );
      const allowPageHref =
        postEl.matches('div[role="dialog"], main') || pathname.startsWith('/p/');
      const shortcode =
        extractIgShortcodeFromUrl(linkEl?.href) ||
        (allowPageHref
          ? extractIgShortcodeFromUrl(
              typeof window !== 'undefined' ? window.location.href : null,
            )
          : null);

      const cachedSlides =
        shortcode && this.lookupCarouselSlides
          ? this.lookupCarouselSlides(shortcode)
          : [];

      const existingBtn = postEl.querySelector<HTMLButtonElement>(
        `[${CAROUSEL_ATTR}="1"]`,
      );
      if (existingBtn) {
        if (cachedSlides.length > 1) {
          existingBtn.dataset.carouselCount = String(cachedSlides.length);
          if (!existingBtn.dataset.state || existingBtn.dataset.state === 'idle') {
            const labelText = this.getCarouselIdleLabel(
              this.getLanguage(),
              cachedSlides.length,
            );
            const labelEl = existingBtn.querySelector('.fb-bd-label');
            if (labelEl) labelEl.textContent = labelText;
            existingBtn.title = labelText;
            existingBtn.setAttribute('aria-label', labelText);
          }
        }
        continue;
      }

      if (postEl.getAttribute(CAROUSEL_ATTACHED_ATTR) === '1') {
        continue;
      }

      const hasCarouselNav = Boolean(
        postEl.querySelector(
          'button[aria-label*="Next" i], button[aria-label*="Tiếp" i], button[aria-label*="Back" i], button[aria-label*="Quay lại" i]',
        ),
      );
      const carouselTrackUl = Array.from(postEl.querySelectorAll('ul')).find(
        (ul) => ul.querySelectorAll(':scope > li img, :scope > li video').length > 1,
      );
      const isCarousel =
        cachedSlides.length > 1 || hasCarouselNav || Boolean(carouselTrackUl);
      if (!isCarousel) continue;

      const mediaHost = this.findCarouselHost(postEl, carouselTrackUl);
      if (!mediaHost) continue;

      this.prepareContainerPosition(mediaHost);
      postEl.setAttribute(CAROUSEL_ATTACHED_ATTR, '1');

      const knownCount =
        cachedSlides.length > 1 ? cachedSlides.length : undefined;

      const btn = this.createButton(
        'carousel',
        async () => {
          let slides =
            shortcode && this.lookupCarouselSlides
              ? this.lookupCarouselSlides(shortcode)
              : [];

          if (
            slides.length <= 1 &&
            shortcode &&
            this.resolveInstagramShortcodeAll
          ) {
            const resolved = await this.resolveInstagramShortcodeAll(shortcode);
            if (resolved.length > 0) {
              slides = resolved;
            }
          }

          if (slides.length === 0) {
            slides = this.collectDomCarouselFallbackSlides(postEl, shortcode);
          }

          if (slides.length === 0) return false;

          if (slides.length > 1) {
            btn.dataset.carouselCount = String(slides.length);
          }

          const currentCtx = this.getPageContext();
          if (this.sendEnqueueDownloads) {
            const resp = await this.sendEnqueueDownloads(slides, currentCtx);
            return Boolean(resp?.ok);
          }

          let anyOk = false;
          for (const slide of slides) {
            const resp = await this.sendDownloadSingle(slide, currentCtx);
            if (resp?.ok) anyOk = true;
          }
          return anyOk;
        },
        {
          isCarousel: true,
          carouselCount: knownCount,
          shortcode,
        },
      );

      mediaHost.appendChild(btn);
    }
  }

  private attachTikTokCarouselButtons(): void {
    const postContainers = new Set<HTMLElement>(
      document.querySelectorAll<HTMLElement>(
        '[data-e2e="detail-photo"], [data-e2e="browse-video"], [data-e2e="feed-video"]',
      ),
    );

    for (const postEl of postContainers) {
      if (
        !postEl.matches('[data-e2e="detail-photo"]') &&
        postEl.querySelector('[data-e2e="detail-photo"]')
      ) {
        continue;
      }
      if (
        postEl.querySelector('video') &&
        !postEl.matches('[data-e2e="detail-photo"]')
      ) {
        continue;
      }
      if (postEl.closest(`[${CAROUSEL_ATTACHED_ATTR}="1"]`)) continue;

      const shortcode = this.findTikTokShortcode(postEl);
      const cachedSlides =
        shortcode && this.lookupCarouselSlides
          ? this.lookupCarouselSlides(shortcode).filter((i) => i.type === 'photo')
          : [];

      const existingBtn = postEl.querySelector<HTMLButtonElement>(
        `[${CAROUSEL_ATTR}="1"]`,
      );
      if (existingBtn) {
        if (cachedSlides.length > 1) {
          existingBtn.dataset.carouselCount = String(cachedSlides.length);
          if (!existingBtn.dataset.state || existingBtn.dataset.state === 'idle') {
            const labelText = this.getCarouselIdleLabel(
              this.getLanguage(),
              cachedSlides.length,
            );
            const labelEl = existingBtn.querySelector('.fb-bd-label');
            if (labelEl) labelEl.textContent = labelText;
            existingBtn.title = labelText;
            existingBtn.setAttribute('aria-label', labelText);
          }
        }
        continue;
      }

      if (postEl.getAttribute(CAROUSEL_ATTACHED_ATTR) === '1') {
        continue;
      }

      const domImgs = Array.from(
        postEl.querySelectorAll<HTMLImageElement>('img'),
      ).filter((img) => !isLikelyAvatarOrIcon(img) && !img.parentElement?.querySelector('video'));
      const hasSwiperNav = Boolean(
        postEl.querySelector(
          '[class*="Swiper" i], [data-e2e="photo-swiper"], button[aria-label*="Next" i], [class*="ArrowRight" i]',
        ),
      );
      const isPhotoCarousel =
        cachedSlides.length > 1 ||
        domImgs.length > 1 ||
        (postEl.matches('[data-e2e="detail-photo"]') && hasSwiperNav && domImgs.length > 0);
      if (!isPhotoCarousel) continue;

      const mediaHost =
        postEl.querySelector<HTMLElement>(`[${ATTACHED_ATTR}="1"]`) ||
        domImgs[0]?.parentElement ||
        postEl;
      if (!mediaHost) continue;

      this.prepareContainerPosition(mediaHost);
      postEl.setAttribute(CAROUSEL_ATTACHED_ATTR, '1');

      const knownCount =
        cachedSlides.length > 1
          ? cachedSlides.length
          : domImgs.length > 1
            ? domImgs.length
            : undefined;

      const btn = this.createButton(
        'carousel',
        async () => {
          let slides =
            shortcode && this.lookupCarouselSlides
              ? this.lookupCarouselSlides(shortcode).filter((i) => i.type === 'photo')
              : [];

          if (
            slides.length <= 1 &&
            shortcode &&
            this.resolveTikTokShortcodeAll
          ) {
            const resolved = await this.resolveTikTokShortcodeAll(shortcode);
            const resolvedPhotos = resolved.filter((i) => i.type === 'photo');
            if (resolvedPhotos.length > 0) {
              slides = resolvedPhotos;
            }
            const audioItem = resolved.find((i) => i.type === 'audio');
            if (audioItem) {
              this.tryAttachTikTokAudioButton(
                mediaHost,
                shortcode,
                'photo',
                audioItem,
              );
            }
          }

          if (slides.length === 0) {
            slides = this.collectDomTikTokPhotoSlides(postEl, shortcode);
          }

          if (slides.length === 0) return false;

          if (slides.length > 1) {
            btn.dataset.carouselCount = String(slides.length);
          }

          const currentCtx = this.getPageContext();
          if (this.sendEnqueueDownloads) {
            const resp = await this.sendEnqueueDownloads(slides, currentCtx);
            return Boolean(resp?.ok);
          }

          let anyOk = false;
          for (const slide of slides) {
            const resp = await this.sendDownloadSingle(slide, currentCtx);
            if (resp?.ok) anyOk = true;
          }
          return anyOk;
        },
        {
          isCarousel: true,
          carouselCount: knownCount,
          shortcode,
        },
      );

      mediaHost.appendChild(btn);
    }
  }

  private collectDomTikTokPhotoSlides(
    postEl: HTMLElement,
    shortcode: string | null,
  ): MediaItem[] {
    const slides: MediaItem[] = [];
    const seen = new Set<string>();
    const imgs = postEl.querySelectorAll<HTMLImageElement>('img');
    for (const img of imgs) {
      if (isLikelyAvatarOrIcon(img)) continue;
      if (img.parentElement?.querySelector('video')) continue;
      const item = this.resolvePhotoItem(img);
      if (!item) continue;
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      slides.push({
        ...item,
        shortcode: item.shortcode || shortcode || undefined,
        slideIndex: item.slideIndex ?? slides.length + 1,
      });
    }
    return slides;
  }

  private attachTikTokAudioButtons(): void {
    const ctx = this.getPageContext();
    if (ctx.platform !== 'tiktok') return;

    const containers = new Set<HTMLElement>(
      document.querySelectorAll<HTMLElement>(
        `[${ATTACHED_ATTR}="1"], [data-e2e="browse-video"], [data-e2e="feed-video"], [data-e2e="detail-photo"], div[class*="DivVideoWrapper"]`,
      ),
    );

    for (const container of containers) {
      if (
        !container.matches('[data-e2e="detail-photo"]') &&
        !container.matches('div[class*="DivVideoWrapper"]') &&
        container.querySelector('div[class*="DivVideoWrapper"], [data-e2e="detail-photo"]')
      ) {
        continue;
      }

      const shortcode = this.findTikTokShortcode(container);
      if (!shortcode) continue;

      const audioItem = this.lookupTikTokAudioItem?.(shortcode) ?? null;
      if (!audioItem) continue;

      const isPhoto =
        container.matches('[data-e2e="detail-photo"]') ||
        Boolean(container.querySelector(`:scope > .${BUTTON_CLASS}[data-variant="photo"]`));
      this.tryAttachTikTokAudioButton(
        container,
        shortcode,
        isPhoto ? 'photo' : 'video',
        audioItem,
      );
    }
  }

  private tryAttachTikTokAudioButton(
    container: HTMLElement,
    shortcode: string,
    anchor: 'video' | 'photo',
    initialAudioItem?: MediaItem | null,
  ): void {
    const postRoot = container.closest<HTMLElement>(
      '[data-e2e="browse-video"], [data-e2e="feed-video"], [data-e2e="detail-photo"]',
    );
    if (
      container.querySelector(`[${AUDIO_ATTR}="1"]`) ||
      postRoot?.querySelector(`[${AUDIO_ATTR}="1"]`)
    ) {
      return;
    }

    this.prepareContainerPosition(container);

    const btn = this.createButton(
      'audio',
      async () => {
        let audioItem =
          (shortcode ? this.lookupTikTokAudioItem?.(shortcode) : null) ||
          initialAudioItem ||
          null;
        if (!audioItem && shortcode && this.resolveTikTokShortcodeAll) {
          const resolved = await this.resolveTikTokShortcodeAll(shortcode);
          audioItem = resolved.find((i) => i.type === 'audio') || null;
        }
        if (!audioItem) return false;
        const resp = await this.sendDownloadSingle(audioItem, this.getPageContext());
        return Boolean(resp?.ok);
      },
      {
        isAudio: true,
        audioAnchor: anchor,
        shortcode,
      },
    );

    container.appendChild(btn);
  }

  private findCarouselHost(
    postEl: HTMLElement,
    carouselTrackUl?: Element,
  ): HTMLElement | null {
    const attached = postEl.querySelector<HTMLElement>(`[${ATTACHED_ATTR}="1"]`);
    if (attached) return attached;
    if (carouselTrackUl?.parentElement) return carouselTrackUl.parentElement;

    const imgs = postEl.querySelectorAll<HTMLImageElement>(
      'img[src*="cdninstagram.com"], img[src*="fbcdn.net"]',
    );
    for (const img of imgs) {
      if (!isLikelyAvatarOrIcon(img) && img.parentElement) {
        return img.parentElement;
      }
    }

    const video = postEl.querySelector<HTMLVideoElement>('video');
    if (video) {
      return this.findVideoContainer(video);
    }

    return postEl;
  }

  private collectDomCarouselFallbackSlides(
    postEl: HTMLElement,
    shortcode: string | null,
  ): MediaItem[] {
    const slides: MediaItem[] = [];
    const seen = new Set<string>();

    const imgs = postEl.querySelectorAll<HTMLImageElement>(
      'img[src*="cdninstagram.com"], img[src*="fbcdn.net"]',
    );
    for (const img of imgs) {
      if (isLikelyAvatarOrIcon(img)) continue;
      if (img.parentElement?.querySelector('video')) continue;
      const item = this.resolvePhotoItem(img);
      if (!item) continue;
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      slides.push({
        ...item,
        shortcode: item.shortcode || shortcode || undefined,
        slideIndex: item.slideIndex ?? slides.length + 1,
      });
    }

    const videos = postEl.querySelectorAll<HTMLVideoElement>('video');
    for (const video of videos) {
      const container = this.findVideoContainer(video);
      if (!container) continue;
      const item = this.resolveVideoItem(container, video);
      if (!item) continue;
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      slides.push({
        ...item,
        shortcode: item.shortcode || shortcode || undefined,
        slideIndex: item.slideIndex ?? slides.length + 1,
      });
    }

    return slides;
  }

  private prepareContainerPosition(container: HTMLElement): void {
    if (typeof window === 'undefined' || !window.getComputedStyle) return;
    const pos = window.getComputedStyle(container).position;
    if (pos === 'static') {
      container.style.position = 'relative';
    }
  }

  private resolvePhotoItem(img: HTMLImageElement): MediaItem | null {
    const src = img.currentSrc || img.src || '';
    if (!src) return null;

    const ctx = this.getPageContext();
    const isStory = this.isStoryContext();
    const closestLink = img.closest<HTMLAnchorElement>('a[href]');

    if (ctx.platform === 'tiktok') {
      const shortcode = this.findTikTokShortcode(img);
      const matched = this.lookupMediaItem({
        url: src,
        shortcode,
        type: 'photo',
      });
      if (matched) {
        return matched;
      }

      const id = hashFallbackId(src);
      return {
        id,
        platform: 'tiktok',
        type: 'photo',
        pageKey: ctx.pageKey,
        pageName: ctx.pageName,
        url: src,
        hdUrl: src,
        width: img.naturalWidth || undefined,
        height: img.naturalHeight || undefined,
        shortcode: shortcode || undefined,
        permalink: shortcode
          ? `https://www.tiktok.com/@_/photo/${encodeURIComponent(shortcode)}`
          : ctx.url,
        discoveredAt: Date.now(),
        source: 'dom',
      };
    }

    if (ctx.platform === 'instagram') {
      const articleLink =
        closestLink ||
        img.closest('article, div[role="dialog"]')?.querySelector<HTMLAnchorElement>(
          'a[href*="/p/"], a[href*="/reel/"]',
        );
      const shortcode =
        extractIgShortcodeFromUrl(articleLink?.href) ||
        extractIgShortcodeFromUrl(
          typeof window !== 'undefined' ? window.location.href : null,
        );

      const matched = this.lookupMediaItem({
        url: src,
        shortcode,
        type: 'photo',
      });
      if (matched) {
        return isStory && !matched.isStory ? { ...matched, isStory: true } : matched;
      }

      const id = hashFallbackId(src);
      return {
        id,
        platform: 'instagram',
        type: 'photo',
        pageKey: ctx.pageKey,
        pageName: ctx.pageName,
        url: src,
        hdUrl: src,
        width: img.naturalWidth || undefined,
        height: img.naturalHeight || undefined,
        shortcode: shortcode || undefined,
        ...(isStory ? { isStory: true } : {}),
        permalink: shortcode
          ? `https://www.instagram.com/p/${encodeURIComponent(shortcode)}/`
          : ctx.url,
        discoveredAt: Date.now(),
        source: 'dom',
      };
    }

    const fbid =
      extractPhotoIdFromUrl(closestLink?.href) ||
      extractPhotoIdFromUrl(
        typeof window !== 'undefined' ? window.location.href : null,
      );

    const matched = this.lookupMediaItem({
      id: fbid,
      url: src,
      type: 'photo',
    });
    if (matched) {
      return isStory && !matched.isStory ? { ...matched, isStory: true } : matched;
    }

    const id = fbid || hashFallbackId(src);
    return {
      id,
      platform: 'facebook',
      type: 'photo',
      pageKey: ctx.pageKey,
      pageName: ctx.pageName,
      url: src,
      hdUrl: src,
      width: img.naturalWidth || undefined,
      height: img.naturalHeight || undefined,
      ...(isStory ? { isStory: true } : {}),
      permalink: fbid
        ? `https://www.facebook.com/photo/?fbid=${encodeURIComponent(fbid)}`
        : ctx.url,
      discoveredAt: Date.now(),
      source: 'dom',
    };
  }

  private resolveVideoItem(
    container: HTMLElement,
    video: HTMLVideoElement | null,
  ): MediaItem | null {
    const ctx = this.getPageContext();
    const isStory = this.isStoryContext();
    const href = typeof window !== 'undefined' ? window.location.href : '';
    const linkEl =
      container.querySelector<HTMLAnchorElement>(
        'a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"], a[href*="/videos/"], a[href*="?v="]',
      ) ||
      container.closest<HTMLAnchorElement>('a[href]') ||
      container.closest('article, div[role="dialog"]')?.querySelector<HTMLAnchorElement>(
        'a[href*="/reel/"], a[href*="/p/"]',
      );

    const shortcode =
      ctx.platform === 'instagram'
        ? extractIgShortcodeFromUrl(linkEl?.href) || extractIgShortcodeFromUrl(href)
        : ctx.platform === 'tiktok'
          ? this.findTikTokShortcode(container)
          : null;

    const videoId =
      container.getAttribute('data-video-id') ||
      container.closest('[data-video-id]')?.getAttribute('data-video-id') ||
      (ctx.platform === 'tiktok' ? shortcode : null) ||
      extractVideoIdFromUrl(linkEl?.href) ||
      extractVideoIdFromUrl(href);

    const isReel =
      ctx.platform !== 'tiktok' &&
      (href.includes('/reel') ||
        Boolean(linkEl?.href.includes('/reel')) ||
        ctx.tabType === 'reels');

    const poster = video?.poster || undefined;
    const rawVideoSrc =
      video?.currentSrc ||
      video?.src ||
      video?.querySelector<HTMLSourceElement>('source[src]')?.src ||
      '';
    const directHttpSrc =
      rawVideoSrc && /^https?:\/\//i.test(rawVideoSrc) ? rawVideoSrc : '';

    const matched = this.lookupMediaItem({
      id: videoId,
      shortcode,
      url: directHttpSrc || undefined,
      posterUrl: poster,
      type: isReel ? 'reel' : 'video',
    });

    if (matched) {
      return isStory && !matched.isStory ? { ...matched, isStory: true } : matched;
    }

    if (directHttpSrc) {
      const id = videoId || shortcode || hashFallbackId(directHttpSrc);
      return {
        id,
        platform: ctx.platform,
        type: isReel ? 'reel' : 'video',
        pageKey: ctx.pageKey,
        pageName: ctx.pageName,
        url: directHttpSrc,
        hdUrl: directHttpSrc,
        thumbnailUrl: poster,
        shortcode: shortcode || undefined,
        ...(isStory ? { isStory: true } : {}),
        permalink:
          linkEl?.href ||
          (ctx.platform === 'tiktok' && shortcode
            ? `https://www.tiktok.com/@_/video/${encodeURIComponent(shortcode)}`
            : href),
        discoveredAt: Date.now(),
        source: 'dom',
      };
    }

    return null;
  }

  private createButton(
    variant: 'photo' | 'video' | 'carousel' | 'audio',
    onTrigger: () => Promise<boolean>,
    options?: CreateButtonOptions,
  ): HTMLButtonElement {
    const lang = this.getLanguage();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = BUTTON_CLASS;
    btn.dataset.variant = variant;
    btn.dataset.state = 'idle';
    if (options?.isCarousel) {
      btn.setAttribute(CAROUSEL_ATTR, '1');
      if (options.carouselCount && options.carouselCount > 1) {
        btn.dataset.carouselCount = String(options.carouselCount);
      }
      if (options.shortcode) {
        btn.dataset.shortcode = options.shortcode;
      }
    }
    if (options?.isAudio) {
      btn.setAttribute(AUDIO_ATTR, '1');
      if (options.audioAnchor) {
        btn.dataset.audioAnchor = options.audioAnchor;
      }
      if (options.shortcode) {
        btn.dataset.shortcode = options.shortcode;
      }
    }

    const idleIcon = variant === 'audio' ? getMusicSvg() : getDownloadSvg();
    const idleLabel = this.getIdleLabelForButton(btn, lang);
    btn.title = idleLabel;
    btn.setAttribute('aria-label', idleLabel);
    btn.innerHTML = `${idleIcon}<span class="fb-bd-label">${idleLabel}</span>`;

    let busy = false;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;

    const stopOnly = (e: Event) => {
      e.stopPropagation();
    };
    btn.addEventListener('pointerdown', stopOnly);
    btn.addEventListener('mousedown', stopOnly);
    btn.addEventListener('mouseup', stopOnly);

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (busy) return;

      if (resetTimer !== null) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }

      const currentLang = this.getLanguage();
      busy = true;
      btn.dataset.state = 'busy';
      btn.innerHTML = `${getSpinnerSvg()}<span class="fb-bd-label">${t(currentLang, 'inlineDownloading')}</span>`;

      let ok = false;
      try {
        ok = await onTrigger();
      } catch {
        ok = false;
      }

      const nextLang = this.getLanguage();
      busy = false;
      if (ok) {
        btn.dataset.state = 'done';
        btn.innerHTML = `${getCheckSvg()}<span class="fb-bd-label">${t(nextLang, 'inlineQueued')}</span>`;
      } else {
        btn.dataset.state = 'error';
        btn.innerHTML = `${getDownloadSvg()}<span class="fb-bd-label">${t(nextLang, 'inlineFailed')}</span>`;
      }

      resetTimer = setTimeout(() => {
        resetTimer = null;
        const resetLang = this.getLanguage();
        const resetLabel = this.getIdleLabelForButton(btn, resetLang);
        btn.dataset.state = 'idle';
        btn.title = resetLabel;
        btn.setAttribute('aria-label', resetLabel);
        btn.innerHTML = `${idleIcon}<span class="fb-bd-label">${resetLabel}</span>`;
      }, 2500);
    });

    return btn;
  }
}

function sendRuntimeAction(
  msg: RuntimeMessage,
): Promise<RuntimeResponse | undefined> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve(undefined);
      return;
    }
    chrome.runtime.sendMessage(msg, (response?: RuntimeResponse) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response);
    });
  });
}

export function sendDownloadSingleMessage(
  item: MediaItem,
  pageContext: PageContext,
): Promise<RuntimeResponse | undefined> {
  return sendRuntimeAction({
    type: 'DOWNLOAD_SINGLE',
    item,
    pageContext,
  });
}

export function sendEnqueueDownloadsMessage(
  items: MediaItem[],
  pageContext: PageContext,
): Promise<RuntimeResponse | undefined> {
  return sendRuntimeAction({
    type: 'ENQUEUE_DOWNLOADS',
    items,
    pageContext,
  });
}
