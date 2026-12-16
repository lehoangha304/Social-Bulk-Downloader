import {
  WINDOW_BRIDGE_CHANNEL,
  type ExtensionSettings,
  type LanguageCode,
  type MediaItem,
  type PageContext,
  type RuntimeMessage,
  type RuntimeResponse,
  type ScanStatus,
  type WindowBridgeMessage,
} from '@shared/types';
import {
  createDefaultSettings,
  detectPageContext,
  mergeMediaItems,
} from '@shared/utils';
import { parseInstagramHydrationScripts } from '../injected/ig-parser';
import { AutoScrollController } from './auto-scroll';
import {
  extractIgShortcodeFromUrl,
  extractPhotoIdFromUrl,
  extractVideoIdFromUrl,
  hashFallbackId,
  InlineButtonManager,
  isLikelyAvatarOrIcon,
  sendDownloadSingleMessage,
  sendEnqueueDownloadsMessage,
  type MediaLookupQuery,
} from './inline-buttons';

function sendRuntimeMessage<T = unknown>(
  message: RuntimeMessage,
): Promise<RuntimeResponse<T> | undefined> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve(undefined);
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (response?: RuntimeResponse<T>) => {
        if (chrome.runtime.lastError) {
          resolve(undefined);
          return;
        }
        resolve(response);
      });
    } catch {
      resolve(undefined);
    }
  });
}

function postBridgeMessage(message: WindowBridgeMessage): void {
  if (typeof window === 'undefined') return;
  window.postMessage(message, '*');
}

function hasItemUpgraded(prev: MediaItem, next: MediaItem): boolean {
  return (
    next.url !== prev.url ||
    next.hdUrl !== prev.hdUrl ||
    next.sdUrl !== prev.sdUrl ||
    next.dashVideoUrl !== prev.dashVideoUrl ||
    next.dashAudioUrl !== prev.dashAudioUrl ||
    Boolean(next.needsMux) !== Boolean(prev.needsMux) ||
    next.source !== prev.source ||
    (next.width ?? 0) > (prev.width ?? 0) ||
    (next.height ?? 0) > (prev.height ?? 0)
  );
}

export class ContentController {
  private currentContext: PageContext;
  private settings: ExtensionSettings = createDefaultSettings();
  private mediaItems: MediaItem[] = [];
  private recentById = new Map<string, MediaItem>();
  private downloadedIds = new Set<string>();
  private lastObservedUrl = '';
  private lastObservedTitle = '';
  private titleObserver: MutationObserver | null = null;
  private urlPollTimer: ReturnType<typeof setInterval> | null = null;
  private navScanTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly autoScroll: AutoScrollController;
  private readonly inlineButtons: InlineButtonManager;

  constructor() {
    this.lastObservedUrl = window.location.href;
    this.lastObservedTitle = document.title;
    this.currentContext = detectPageContext(
      this.lastObservedUrl,
      this.lastObservedTitle,
    );

    this.autoScroll = new AutoScrollController({
      onStatusChange: (status: ScanStatus) => {
        void sendRuntimeMessage({
          type: 'SCAN_STATUS_UPDATE',
          status,
        });
      },
      onAfterScroll: () => {
        this.scanDomForMedia();
        this.inlineButtons.scanAndAttach();
      },
    });

    this.inlineButtons = new InlineButtonManager({
      getLanguage: (): LanguageCode => this.settings.language,
      getPageContext: (): PageContext => this.currentContext,
      lookupMediaItem: (query) => this.lookupMediaItem(query),
      lookupCarouselSlides: (shortcode) => this.lookupCarouselSlides(shortcode),
      resolveInstagramShortcode: (shortcode, preferredType) =>
        this.resolveInstagramShortcode(shortcode, preferredType),
      resolveInstagramShortcodeAll: (shortcode) =>
        this.resolveInstagramShortcodeAll(shortcode),
      sendDownloadSingle: (item, ctx) => sendDownloadSingleMessage(item, ctx),
      sendEnqueueDownloads: (items, ctx) =>
        sendEnqueueDownloadsMessage(items, ctx),
    });
  }

  getScanStatus(): ScanStatus {
    return this.autoScroll.getStatus();
  }

  init(): void {
    this.setupWindowBridge();
    this.setupRuntimeListeners();
    this.setupNavigationWatchers();
    this.inlineButtons.start();

    postBridgeMessage({
      channel: WINDOW_BRIDGE_CHANNEL,
      type: 'REQUEST_REFRESH_CAPTURE',
    });

    void this.syncInitialState();
    this.scanDomForMedia();
  }

  private async syncInitialState(): Promise<void> {
    await sendRuntimeMessage({
      type: 'PAGE_CONTEXT_CHANGED',
      pageContext: this.currentContext,
    });

    const stateResp = await sendRuntimeMessage<{
      settings?: ExtensionSettings;
      downloadedIds?: string[];
    }>({ type: 'GET_STATE' });

    if (stateResp?.ok && stateResp.data) {
      if (stateResp.data.settings) {
        this.settings = { ...this.settings, ...stateResp.data.settings };
        this.inlineButtons.refreshLabels();
      }
      if (Array.isArray(stateResp.data.downloadedIds)) {
        this.applyDownloadedIds(
          this.currentContext.pageKey,
          stateResp.data.downloadedIds,
        );
      }
    } else {
      await this.fetchDownloadedIdsForCurrentPage();
    }
  }

  private async fetchDownloadedIdsForCurrentPage(): Promise<void> {
    const pageKey = this.currentContext.pageKey;
    const resp = await sendRuntimeMessage<string[]>({
      type: 'GET_DOWNLOADED_IDS',
      pageKey,
    });
    if (resp?.ok && Array.isArray(resp.data)) {
      this.applyDownloadedIds(pageKey, resp.data);
    }
  }

  private setupWindowBridge(): void {
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as Partial<WindowBridgeMessage> | undefined;
      if (!data || data.channel !== WINDOW_BRIDGE_CHANNEL) return;

      switch (data.type) {
        case 'INTERCEPTOR_READY':
          postBridgeMessage({
            channel: WINDOW_BRIDGE_CHANNEL,
            type: 'REQUEST_REFRESH_CAPTURE',
          });
          break;
        case 'MEDIA_CAPTURED':
          if (Array.isArray(data.items) && data.items.length > 0) {
            this.ingestCapturedItems(data.items);
          }
          break;
        case 'CONTEXT_UPDATED':
          this.handlePotentialNavigation(
            data.url || window.location.href,
            data.title ?? document.title,
          );
          break;
        case 'GUARD_TRIGGERED':
          this.handleGuardTriggered(data);
          break;
        default:
          break;
      }
    });
  }

  private handleGuardTriggered(
    data: Partial<Extract<WindowBridgeMessage, { type: 'GUARD_TRIGGERED' }>>,
  ): void {
    if (!data.reason) return;
    if (this.autoScroll.getStatus().state === 'scanning') {
      this.autoScroll.pause();
    }
    void sendRuntimeMessage({
      type: 'GUARD_TRIGGERED',
      reason: data.reason,
      platform: data.platform || this.currentContext.platform || 'facebook',
      statusCode: data.statusCode,
      url: data.url || window.location.href,
      tabId: this.currentContext.tabId,
    });
  }

  private setupRuntimeListeners(): void {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;

    chrome.runtime.onMessage.addListener(
      (
        message: RuntimeMessage,
        _sender: chrome.runtime.MessageSender,
        sendResponse: (response: RuntimeResponse) => void,
      ) => {
        switch (message.type) {
          case 'CMD_START_SCAN': {
            this.settings = { ...this.settings, ...message.settings };
            this.inlineButtons.refreshLabels();
            this.refreshContextNow();
            this.scanDomForMedia();
            this.autoScroll.start(
              message.filter,
              this.settings,
              this.currentContext,
              this.mediaItems,
              this.downloadedIds,
            );
            sendResponse({ ok: true });
            return false;
          }
          case 'CMD_PAUSE_SCAN': {
            this.autoScroll.pause();
            sendResponse({ ok: true });
            return false;
          }
          case 'CMD_RESUME_SCAN': {
            this.autoScroll.resume();
            sendResponse({ ok: true });
            return false;
          }
          case 'CMD_STOP_SCAN': {
            this.autoScroll.stop();
            sendResponse({ ok: true });
            return false;
          }
          case 'CMD_GET_PAGE_CONTEXT': {
            this.refreshContextNow();
            sendResponse({ ok: true, data: this.currentContext });
            return false;
          }
          case 'CMD_SYNC_DOWNLOADED_IDS': {
            this.applyDownloadedIds(message.pageKey, message.downloadedIds);
            sendResponse({ ok: true });
            return false;
          }
          case 'UPDATE_SETTINGS': {
            this.settings = { ...this.settings, ...message.settings };
            this.inlineButtons.refreshLabels();
            sendResponse({ ok: true });
            return false;
          }
          default:
            return false;
        }
      },
    );
  }

  private setupNavigationWatchers(): void {
    window.addEventListener('popstate', () => {
      this.handlePotentialNavigation(window.location.href, document.title);
    });
    window.addEventListener('hashchange', () => {
      this.handlePotentialNavigation(window.location.href, document.title);
    });

    const observeTitle = () => {
      if (typeof MutationObserver === 'undefined') return;
      const titleEl = document.querySelector('title');
      if (!titleEl) return;
      this.titleObserver?.disconnect();
      this.titleObserver = new MutationObserver(() => {
        this.handlePotentialNavigation(window.location.href, document.title);
      });
      this.titleObserver.observe(titleEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    };
    observeTitle();

    // Polling fallback for Facebook SPA pushState/replaceState transitions
    if (this.urlPollTimer !== null) {
      clearInterval(this.urlPollTimer);
    }
    this.urlPollTimer = setInterval(() => {
      this.handlePotentialNavigation(window.location.href, document.title);
    }, 800);
  }

  destroy(): void {
    this.autoScroll.destroy();
    this.inlineButtons.destroy();
    this.titleObserver?.disconnect();
    this.titleObserver = null;
    if (this.urlPollTimer !== null) {
      clearInterval(this.urlPollTimer);
      this.urlPollTimer = null;
    }
    if (this.navScanTimer !== null) {
      clearTimeout(this.navScanTimer);
      this.navScanTimer = null;
    }
  }

  private refreshContextNow(): void {
    this.lastObservedUrl = window.location.href;
    this.lastObservedTitle = document.title;
    this.currentContext = detectPageContext(
      this.lastObservedUrl,
      this.lastObservedTitle,
    );
  }

  private handlePotentialNavigation(nextUrl: string, nextTitle: string): void {
    if (
      nextUrl === this.lastObservedUrl &&
      nextTitle === this.lastObservedTitle
    ) {
      return;
    }

    const urlChanged = nextUrl !== this.lastObservedUrl;
    this.lastObservedUrl = nextUrl;
    this.lastObservedTitle = nextTitle;

    const prevContext = this.currentContext;
    const nextContext = detectPageContext(nextUrl, nextTitle);

    const pageKeyChanged = nextContext.pageKey !== prevContext.pageKey;
    const tabChanged = nextContext.tabType !== prevContext.tabType;
    const nameChanged = nextContext.pageName !== prevContext.pageName;

    this.currentContext = nextContext;

    if (pageKeyChanged) {
      this.mediaItems = [];
      this.downloadedIds.clear();
      this.autoScroll.resetForNavigation(nextContext);
      void this.fetchDownloadedIdsForCurrentPage();
    }

    if (urlChanged || pageKeyChanged || tabChanged || nameChanged) {
      void sendRuntimeMessage({
        type: 'PAGE_CONTEXT_CHANGED',
        pageContext: nextContext,
      });
    }

    if (urlChanged) {
      postBridgeMessage({
        channel: WINDOW_BRIDGE_CHANNEL,
        type: 'REQUEST_REFRESH_CAPTURE',
      });
      if (this.navScanTimer !== null) {
        clearTimeout(this.navScanTimer);
      }
      this.navScanTimer = setTimeout(() => {
        this.navScanTimer = null;
        this.scanDomForMedia();
        this.inlineButtons.scanAndAttach();
      }, 500);
    }
  }

  private applyDownloadedIds(pageKey: string, ids: string[]): void {
    if (pageKey !== this.currentContext.pageKey) return;
    this.downloadedIds = new Set(ids);
    if (this.mediaItems.length > 0) {
      this.mediaItems = this.mediaItems.map((item) => ({
        ...item,
        alreadyDownloaded:
          Boolean(item.alreadyDownloaded) || this.downloadedIds.has(item.id),
      }));
    }
    this.autoScroll.setDownloadedIds(pageKey, this.downloadedIds);
  }

  private ingestCapturedItems(rawItems: MediaItem[]): void {
    if (rawItems.length === 0) return;

    const normalized = rawItems
      .filter((item) => Boolean(item && item.id && item.url))
      .map((item) => ({
        ...item,
        platform: item.platform || this.currentContext.platform,
        pageKey: item.pageKey || this.currentContext.pageKey,
        pageName: item.pageName || this.currentContext.pageName,
        alreadyDownloaded:
          Boolean(item.alreadyDownloaded) || this.downloadedIds.has(item.id),
      }));

    if (normalized.length === 0) return;

    const prevMap = new Map<string, MediaItem>();
    for (const existing of this.mediaItems) {
      prevMap.set(`${existing.type}:${existing.id}`, existing);
    }

    const { items: mergedItems } = mergeMediaItems(this.mediaItems, normalized);
    this.mediaItems = mergedItems;

    const changedItems: MediaItem[] = [];
    for (const item of mergedItems) {
      this.rememberForLookup(item);
      const key = `${item.type}:${item.id}`;
      const prev = prevMap.get(key);
      if (!prev || hasItemUpgraded(prev, item)) {
        changedItems.push(item);
      }
    }

    if (changedItems.length > 0) {
      void sendRuntimeMessage({
        type: 'MEDIA_DISCOVERED',
        items: changedItems,
        pageContext: this.currentContext,
      });
      this.autoScroll.onItemsUpdated(
        this.mediaItems,
        changedItems,
        this.currentContext,
      );
    }
  }

  private rememberForLookup(item: MediaItem): void {
    const key = `${item.type}:${item.id}`;
    const existing = this.recentById.get(key);
    if (existing) {
      const [merged] = mergeMediaItems([existing], [item]).items;
      this.recentById.set(key, merged);
    } else {
      this.recentById.set(key, item);
      if (this.recentById.size > 2000) {
        const oldestKey = this.recentById.keys().next().value;
        if (oldestKey) this.recentById.delete(oldestKey);
      }
    }
  }

  private lookupMediaItem(query: MediaLookupQuery): MediaItem | null {
    if (query.id) {
      if (query.type) {
        const typedMatch = this.recentById.get(`${query.type}:${query.id}`);
        if (typedMatch) return typedMatch;
      }
      for (const candidate of this.recentById.values()) {
        if (candidate.id === query.id) {
          return candidate;
        }
      }
    }

    if (query.url) {
      for (const candidate of this.mediaItems) {
        if (
          candidate.hdUrl === query.url ||
          candidate.url === query.url ||
          candidate.sdUrl === query.url
        ) {
          return candidate;
        }
      }
      for (const candidate of this.recentById.values()) {
        if (
          candidate.hdUrl === query.url ||
          candidate.url === query.url ||
          candidate.sdUrl === query.url
        ) {
          return candidate;
        }
      }
    }

    if (query.posterUrl) {
      for (const candidate of this.recentById.values()) {
        if (candidate.thumbnailUrl === query.posterUrl) {
          return candidate;
        }
      }
    }

    if (query.shortcode) {
      for (const candidate of this.recentById.values()) {
        if (
          candidate.shortcode === query.shortcode &&
          (!query.type || candidate.type === query.type)
        ) {
          return candidate;
        }
      }
      for (const candidate of this.recentById.values()) {
        if (candidate.shortcode === query.shortcode) {
          return candidate;
        }
      }
    }

    return null;
  }

  lookupCarouselSlides(shortcode: string): MediaItem[] {
    if (!shortcode) return [];
    const candidates: MediaItem[] = [];
    for (const item of this.mediaItems) {
      if (item.shortcode === shortcode) {
        candidates.push(item);
      }
    }
    for (const item of this.recentById.values()) {
      if (item.shortcode === shortcode) {
        candidates.push(item);
      }
    }
    if (candidates.length === 0) return [];
    const { items } = mergeMediaItems([], candidates);
    return items.sort((a, b) => (a.slideIndex ?? 0) - (b.slideIndex ?? 0));
  }

  async resolveInstagramShortcodeAll(
    shortcode: string,
    preferredType?: MediaItem['type'],
  ): Promise<MediaItem[]> {
    if (!shortcode) return [];

    const paths: Array<'p' | 'reel'> =
      preferredType === 'reel' ? ['reel', 'p'] : ['p', 'reel'];

    for (const pathType of paths) {
      try {
        const targetUrl = `https://www.instagram.com/${pathType}/${encodeURIComponent(shortcode)}/`;
        const res = await fetch(targetUrl, { credentials: 'include' });
        if (!res.ok) continue;
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const parsed = parseInstagramHydrationScripts(doc, targetUrl, Date.now());
        if (parsed.length === 0) continue;
        this.ingestCapturedItems(parsed);

        const cached = this.lookupCarouselSlides(shortcode);
        if (cached.length > 0) {
          return cached;
        }
        const matching = parsed.filter((item) => item.shortcode === shortcode);
        const slides = matching.length > 0 ? matching : parsed;
        return [...slides].sort(
          (a, b) => (a.slideIndex ?? 0) - (b.slideIndex ?? 0),
        );
      } catch {
        // Try next path or fall back to cached slides
      }
    }

    return this.lookupCarouselSlides(shortcode);
  }

  private async resolveInstagramShortcode(
    shortcode: string,
    preferredType?: MediaItem['type'],
  ): Promise<MediaItem | null> {
    const slides = await this.resolveInstagramShortcodeAll(
      shortcode,
      preferredType,
    );
    if (slides.length === 0) return null;
    return (
      slides.find(
        (i) =>
          i.shortcode === shortcode &&
          (!preferredType || i.type === preferredType),
      ) ||
      slides.find((i) => i.shortcode === shortcode) ||
      slides[0] ||
      null
    );
  }

  /**
   * Lightweight DOM fallback scanner for visible Facebook / Instagram photos and direct
   * non-blob videos when GraphQL hydration did not capture an item yet.
   * All items are tagged `source: 'dom'` so network HD metadata always wins.
   */
  scanDomForMedia(): void {
    if (typeof document === 'undefined') return;

    const discovered: MediaItem[] = [];
    const seenKeys = new Set<string>();
    const now = Date.now();
    const ctx = this.currentContext;
    const isStory = ctx.tabType === 'stories';

    if (ctx.platform === 'instagram') {
      const igImgs = document.querySelectorAll<HTMLImageElement>(
        isStory
          ? 'img[src*="cdninstagram.com"], img[src*="fbcdn.net"]'
          : 'article img[src*="cdninstagram.com"], article img[src*="fbcdn.net"], main img[src*="cdninstagram.com"], main img[src*="fbcdn.net"], div[role="dialog"] img[src*="cdninstagram.com"], div[role="dialog"] img[src*="fbcdn.net"]',
      );

      for (const img of igImgs) {
        if (isStory) {
          if (img.closest('header, nav, [role="navigation"], [aria-hidden="true"]')) {
            continue;
          }
          if (img.parentElement?.querySelector('video')) continue;
        }
        if (isLikelyAvatarOrIcon(img)) continue;
        const src = img.currentSrc || img.src;
        if (!src) continue;

        const anchor = img.closest<HTMLAnchorElement>('a[href*="/p/"], a[href*="/reel/"]');
        const shortcode =
          extractIgShortcodeFromUrl(anchor?.href) ||
          extractIgShortcodeFromUrl(window.location.href);
        const id = hashFallbackId(src);
        const key = `photo:${id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        discovered.push({
          id,
          platform: 'instagram',
          type: 'photo',
          pageKey: ctx.pageKey,
          pageName: ctx.pageName,
          url: src,
          thumbnailUrl: src,
          width: img.naturalWidth || undefined,
          height: img.naturalHeight || undefined,
          shortcode: shortcode || undefined,
          ...(isStory ? { isStory: true } : {}),
          permalink: anchor?.href
            ? anchor.href
            : shortcode
              ? `https://www.instagram.com/p/${shortcode}/`
              : isStory
                ? window.location.href
                : undefined,
          discoveredAt: now,
          source: 'dom',
        });
      }

      const igVideos = document.querySelectorAll<HTMLVideoElement>('video');
      for (const video of igVideos) {
        if (isStory && video.closest('[aria-hidden="true"]')) continue;
        const rawSrc = video.currentSrc || video.src || '';
        if (!rawSrc || !/^https?:\/\//i.test(rawSrc)) continue;

        const container = video.closest<HTMLElement>('article, div[role="dialog"], main, section');
        const anchor =
          video.closest<HTMLAnchorElement>('a[href]') ||
          container?.querySelector<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/p/"]');
        const shortcode =
          extractIgShortcodeFromUrl(anchor?.href) ||
          extractIgShortcodeFromUrl(window.location.href);
        const isReel =
          ctx.tabType === 'reels' ||
          window.location.pathname.includes('/reel') ||
          Boolean(anchor?.href.includes('/reel'));
        const mediaType = isReel ? 'reel' : 'video';
        const videoId = shortcode || hashFallbackId(rawSrc);
        const key = `${mediaType}:${videoId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        discovered.push({
          id: videoId,
          platform: 'instagram',
          type: mediaType,
          pageKey: ctx.pageKey,
          pageName: ctx.pageName,
          url: rawSrc,
          thumbnailUrl: video.poster || undefined,
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          shortcode: shortcode || undefined,
          ...(isStory ? { isStory: true } : {}),
          permalink: anchor?.href || (isStory ? window.location.href : undefined),
          discoveredAt: now,
          source: 'dom',
        });
      }

      if (discovered.length > 0) {
        this.ingestCapturedItems(discovered);
      }
      return;
    }

    const photoImgs = document.querySelectorAll<HTMLImageElement>(
      isStory
        ? 'div[role="main"] img[src*="fbcdn.net"], div[role="dialog"] img[src*="fbcdn.net"], [data-pagelet*="Stories" i] img[src*="fbcdn.net"], section img[src*="fbcdn.net"], img[src*="fbcdn.net"]'
        : 'a[href*="/photo"] img[src*="fbcdn.net"], div[role="dialog"] img[src*="fbcdn.net"], div[role="main"] img[data-visualcompletion="media-vc-image"][src*="fbcdn.net"]',
    );

    for (const img of photoImgs) {
      if (isStory) {
        if (img.closest('header, nav, [role="navigation"], [aria-hidden="true"]')) {
          continue;
        }
        if (img.parentElement?.querySelector('video')) continue;
      }
      if (isLikelyAvatarOrIcon(img)) continue;
      const src = img.currentSrc || img.src;
      if (!src) continue;

      const anchor = img.closest<HTMLAnchorElement>('a[href]');
      const fbid =
        extractPhotoIdFromUrl(anchor?.href) ||
        extractPhotoIdFromUrl(window.location.href);
      const id = fbid || hashFallbackId(src);
      const key = `photo:${id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      discovered.push({
        id,
        platform: 'facebook',
        type: 'photo',
        pageKey: ctx.pageKey,
        pageName: ctx.pageName,
        url: src,
        thumbnailUrl: src,
        width: img.naturalWidth || undefined,
        height: img.naturalHeight || undefined,
        ...(isStory ? { isStory: true } : {}),
        permalink: anchor?.href
          ? anchor.href
          : fbid
            ? `https://www.facebook.com/photo/?fbid=${encodeURIComponent(fbid)}`
            : isStory
              ? window.location.href
              : undefined,
        discoveredAt: now,
        source: 'dom',
      });
    }

    const videos = document.querySelectorAll<HTMLVideoElement>('video');
    for (const video of videos) {
      if (isStory && video.closest('[aria-hidden="true"]')) continue;
      const rawSrc = video.currentSrc || video.src || '';
      if (!rawSrc || !/^https?:\/\//i.test(rawSrc)) continue;

      const container = video.closest<HTMLElement>('div[data-video-id]');
      const anchor =
        video.closest<HTMLAnchorElement>('a[href]') ||
        container?.querySelector<HTMLAnchorElement>(
          'a[href*="/reel/"], a[href*="/videos/"], a[href*="?v="]',
        );

      const videoId =
        container?.getAttribute('data-video-id') ||
        extractVideoIdFromUrl(anchor?.href) ||
        extractVideoIdFromUrl(window.location.href) ||
        hashFallbackId(rawSrc);

      const isReel =
        ctx.tabType === 'reels' ||
        window.location.pathname.includes('/reel') ||
        Boolean(anchor?.href.includes('/reel'));
      const mediaType = isReel ? 'reel' : 'video';
      const key = `${mediaType}:${videoId}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      discovered.push({
        id: videoId,
        platform: 'facebook',
        type: mediaType,
        pageKey: ctx.pageKey,
        pageName: ctx.pageName,
        url: rawSrc,
        thumbnailUrl: video.poster || undefined,
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        ...(isStory ? { isStory: true } : {}),
        permalink: anchor?.href || (isStory ? window.location.href : undefined),
        discoveredAt: now,
        source: 'dom',
      });
    }

    if (discovered.length > 0) {
      this.ingestCapturedItems(discovered);
    }
  }
}

const isVitest =
  typeof globalThis !== 'undefined' &&
  Boolean((globalThis as Record<string, unknown>).__vitest_worker__);

if (!isVitest) {
  const controller = new ContentController();
  controller.init();
}
