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
const BUTTON_CLASS = 'fb-bd-inline-btn';

const FBID_QUERY_RE = /[?&](?:fbid|v|story_fbid)=(\d{5,})/;
const PHOTOS_PATH_ID_RE = /\/photos\/(?:[^/]+\/)?(\d{5,})(?:\/|\?|$)/;
const REEL_PATH_ID_RE = /\/reels?\/(\d{5,})(?:\/|\?|$)/;
const VIDEOS_PATH_ID_RE = /\/videos\/(?:[^/]+\/)?(\d{5,})(?:\/|\?|$)/;
const IG_SHORTCODE_RE = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})(?:\/|\?|$)/;
const TINY_THUMB_URL_RE = /(?:[/_][sp](?:24|32|40|48|50|60|64|72|80|96|100|112|120|150)x\d+|emoji\.php|\/images\/emoji)/i;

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

export function isLikelyAvatarOrIcon(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src || '';
  if (!src || (!src.includes('fbcdn.net') && !src.includes('cdninstagram.com'))) return true;
  if (TINY_THUMB_URL_RE.test(src)) return true;

  const alt = (img.alt || '').toLowerCase();
  if (alt.includes('profile picture')) return true;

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
  resolveInstagramShortcode?: (
    shortcode: string,
    preferredType?: MediaType,
  ) => Promise<MediaItem | null>;
  sendDownloadSingle: (
    item: MediaItem,
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;
}

/**
 * Attaches unobtrusive quick-download buttons on Facebook Photo Lightbox views
 * and Reels / Video players via a throttled MutationObserver.
 */
export class InlineButtonManager {
  private readonly getLanguage: () => LanguageCode;
  private readonly getPageContext: () => PageContext;
  private readonly lookupMediaItem: (
    query: MediaLookupQuery,
  ) => MediaItem | null;
  private readonly resolveInstagramShortcode?: (
    shortcode: string,
    preferredType?: MediaType,
  ) => Promise<MediaItem | null>;
  private readonly sendDownloadSingle: (
    item: MediaItem,
    pageContext: PageContext,
  ) => Promise<RuntimeResponse | undefined>;

  private observer: MutationObserver | null = null;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;
  private started = false;

  constructor(options: InlineButtonManagerOptions) {
    this.getLanguage = options.getLanguage;
    this.getPageContext = options.getPageContext;
    this.lookupMediaItem = options.lookupMediaItem;
    this.resolveInstagramShortcode = options.resolveInstagramShortcode;
    this.sendDownloadSingle = options.sendDownloadSingle;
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
        const labelEl = btn.querySelector('.fb-bd-label');
        if (labelEl) {
          labelEl.textContent = t(lang, 'inlineDownload');
        }
        btn.title = t(lang, 'inlineDownload');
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

  private attachPhotoViewerButtons(): void {
    const ctx = this.getPageContext();
    const pathname =
      typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';

    if (ctx.platform === 'instagram') {
      const igImgs = document.querySelectorAll<HTMLImageElement>(
        'article img[src*="cdninstagram.com"], article img[src*="fbcdn.net"], div[role="dialog"] img[src*="cdninstagram.com"], div[role="dialog"] img[src*="fbcdn.net"], main img[src*="cdninstagram.com"], main img[src*="fbcdn.net"]',
      );
      const isSinglePostRoute =
        pathname.startsWith('/p/') || pathname.startsWith('/reel');
      for (const img of igImgs) {
        // Avoid cluttering profile grid tiles unless inside <article>, lightbox <dialog>, or single post view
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
  }

  private tryAttachPhotoButton(img: HTMLImageElement): void {
    if (isLikelyAvatarOrIcon(img)) return;
    const container = img.parentElement;
    if (!container) return;
    if (
      container.getAttribute(ATTACHED_ATTR) === '1' ||
      container.querySelector(`:scope > .${BUTTON_CLASS}`)
    ) {
      return;
    }

    this.prepareContainerPosition(container);
    container.setAttribute(ATTACHED_ATTR, '1');

    const btn = this.createButton('photo', async () => {
      const item = this.resolvePhotoItem(img);
      if (!item) return false;
      const resp = await this.sendDownloadSingle(item, this.getPageContext());
      return Boolean(resp?.ok);
    });

    container.appendChild(btn);
  }

  private attachVideoAndReelButtons(): void {
    const seenContainers = new Set<HTMLElement>();

    const videoIdNodes = document.querySelectorAll<HTMLElement>(
      'div[data-video-id]',
    );
    for (const node of videoIdNodes) {
      seenContainers.add(node);
      this.tryAttachVideoButton(node, node.querySelector('video'));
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
      container.querySelector(`:scope > .${BUTTON_CLASS}`)
    ) {
      return;
    }
    if (container.closest(`.${BUTTON_CLASS}`)) return;

    this.prepareContainerPosition(container);
    container.setAttribute(ATTACHED_ATTR, '1');

    const btn = this.createButton('video', async () => {
      let item = this.resolveVideoItem(container, video);
      if (!item && this.getPageContext().platform === 'instagram' && this.resolveInstagramShortcode) {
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
            this.getPageContext().tabType === 'reels';
          item = await this.resolveInstagramShortcode(shortcode, isReel ? 'reel' : 'video');
        }
      }
      if (!item) return false;
      const resp = await this.sendDownloadSingle(item, this.getPageContext());
      return Boolean(resp?.ok);
    });

    container.appendChild(btn);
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
    const closestLink = img.closest<HTMLAnchorElement>('a[href]');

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
        return matched;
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
      return matched;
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
        : null;

    const videoId =
      container.getAttribute('data-video-id') ||
      container.closest('[data-video-id]')?.getAttribute('data-video-id') ||
      extractVideoIdFromUrl(linkEl?.href) ||
      extractVideoIdFromUrl(href);

    const isReel =
      href.includes('/reel') ||
      Boolean(linkEl?.href.includes('/reel')) ||
      ctx.tabType === 'reels';

    const poster = video?.poster || undefined;
    const rawVideoSrc = video?.currentSrc || video?.src || '';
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
      return matched;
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
        permalink: linkEl?.href || href,
        discoveredAt: Date.now(),
        source: 'dom',
      };
    }

    return null;
  }

  private createButton(
    variant: 'photo' | 'video',
    onTrigger: () => Promise<boolean>,
  ): HTMLButtonElement {
    const lang = this.getLanguage();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = BUTTON_CLASS;
    btn.dataset.variant = variant;
    btn.dataset.state = 'idle';
    btn.title = t(lang, 'inlineDownload');
    btn.setAttribute('aria-label', t(lang, 'inlineDownload'));
    btn.innerHTML = `${getDownloadSvg()}<span class="fb-bd-label">${t(lang, 'inlineDownload')}</span>`;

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
        btn.dataset.state = 'idle';
        btn.innerHTML = `${getDownloadSvg()}<span class="fb-bd-label">${t(resetLang, 'inlineDownload')}</span>`;
      }, 2500);
    });

    return btn;
  }
}

export function sendDownloadSingleMessage(
  item: MediaItem,
  pageContext: PageContext,
): Promise<RuntimeResponse | undefined> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve(undefined);
      return;
    }
    const msg: RuntimeMessage = {
      type: 'DOWNLOAD_SINGLE',
      item,
      pageContext,
    };
    chrome.runtime.sendMessage(msg, (response?: RuntimeResponse) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response);
    });
  });
}
