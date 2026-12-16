import {
  WINDOW_BRIDGE_CHANNEL,
  type GuardReason,
  type MediaItem,
  type Platform,
  type WindowBridgeMessage,
} from '@shared/types';
import { mergeMediaItems } from '@shared/utils';
import {
  extractMediaFromPayload,
  parseGraphQLResponseText,
  parseHydrationScripts,
} from './parser';
import {
  extractInstagramMediaFromPayload,
  isInstagramHostname,
  parseInstagramHydrationScripts,
} from './ig-parser';

const INTERCEPTOR_VERSION = '1.2.0';
const GUARD_FLAG = '__FB_BULK_DOWNLOADER_INTERCEPTOR_ACTIVE__';
const BATCH_FLUSH_DELAY_MS = 120;
const MAX_BATCH_SIZE = 30;
const MAX_SEEN_FINGERPRINTS = 4000;
const GUARD_THROTTLE_MS = 10_000;

interface XhrMeta {
  method: string;
  url: string;
}

export function isTargetApiUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const resolved = new URL(rawUrl, window.location.href);
    const path = resolved.pathname.toLowerCase();
    return (
      path.includes('/api/graphql') ||
      path.endsWith('/graphql') ||
      path.includes('/graphql/') ||
      path.includes('/api/v1/feed/reels_media') ||
      path.startsWith('/api/v1/feed/') ||
      path.startsWith('/api/v1/clips/') ||
      path.startsWith('/api/v1/media/') ||
      path.startsWith('/api/v1/tags/') ||
      path.startsWith('/api/v1/users/')
    );
  } catch {
    const lower = rawUrl.toLowerCase();
    return (
      lower.includes('/api/graphql') ||
      lower.includes('/graphql') ||
      lower.includes('/api/v1/feed/reels_media') ||
      lower.includes('/api/v1/feed/') ||
      lower.includes('/api/v1/clips/') ||
      lower.includes('/api/v1/media/')
    );
  }
}

export function getPlatformFromHostname(hostname: string): Platform {
  return isInstagramHostname(hostname) ? 'instagram' : 'facebook';
}

export function detectGuardReasonFromPathname(pathname: string): GuardReason | null {
  if (!pathname) return null;
  const lower = pathname.toLowerCase();
  if (/\/checkpoint(?:\/|$)/i.test(lower)) {
    return 'checkpoint';
  }
  if (/\/accounts\/login(?:\/|$)/i.test(lower) || /\/login\.php(?:$|\/)/i.test(lower)) {
    return 'login_wall';
  }
  return null;
}

export function detectGuardReasonFromUrl(
  rawUrl: string | undefined | null,
  baseHref?: string,
): GuardReason | null {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const resolved = new URL(rawUrl, baseHref || window.location.href);
    return detectGuardReasonFromPathname(resolved.pathname);
  } catch {
    return null;
  }
}

export function detectGuardReason(
  statusCode: number | undefined,
  responseUrl: string | undefined | null,
  locationPathname: string,
  baseHref?: string,
): GuardReason | null {
  if (statusCode === 429) {
    return 'rate_limit_429';
  }
  return (
    detectGuardReasonFromUrl(responseUrl, baseHref) ??
    detectGuardReasonFromPathname(locationPathname)
  );
}

function extractByPlatform(payload: unknown, pageUrl: string, discoveredAt: number): MediaItem[] {
  let isIg = false;
  try {
    isIg = isInstagramHostname(new URL(pageUrl).hostname);
  } catch {
    isIg = isInstagramHostname(window.location.hostname);
  }
  if (isIg) {
    return extractInstagramMediaFromPayload(payload, { pageUrl, discoveredAt });
  }
  return extractMediaFromPayload(payload, { pageUrl, discoveredAt }).map((item) => ({
    ...item,
    platform: item.platform ?? 'facebook',
  }));
}

function postToBridge(message: WindowBridgeMessage): void {
  try {
    window.postMessage(message, '*');
  } catch {
    // Ignore postMessage errors if window is tearing down
  }
}

function buildItemFingerprint(item: MediaItem): string {
  return [
    item.type,
    item.id,
    item.hdUrl || '',
    item.url || '',
    item.dashVideoUrl || '',
    item.dashAudioUrl || '',
    item.needsMux ? '1' : '0',
    item.albumName || '',
    item.isStory ? '1' : '0',
  ].join('|');
}

(function initInterceptor() {
  const globalWin = window as unknown as Record<string, unknown>;
  if (globalWin[GUARD_FLAG]) {
    return;
  }
  globalWin[GUARD_FLAG] = true;

  let lastUrl = window.location.href;
  let pendingBatch: MediaItem[] = [];
  let pendingPageUrl = window.location.href;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  const seenFingerprints = new Map<string, string>();
  const lastGuardEmitByReason = new Map<GuardReason, number>();

  function emitGuardIfNeeded(
    reason: GuardReason | null,
    url: string,
    statusCode?: number,
  ): void {
    if (!reason) return;
    const now = Date.now();
    const lastEmit = lastGuardEmitByReason.get(reason) ?? 0;
    if (now - lastEmit < GUARD_THROTTLE_MS) {
      return;
    }
    lastGuardEmitByReason.set(reason, now);

    postToBridge({
      channel: WINDOW_BRIDGE_CHANNEL,
      type: 'GUARD_TRIGGERED',
      reason,
      platform: getPlatformFromHostname(window.location.hostname),
      ...(statusCode !== undefined ? { statusCode } : {}),
      url,
    });
  }

  function checkLocationGuard(): void {
    const reason = detectGuardReasonFromPathname(window.location.pathname);
    emitGuardIfNeeded(reason, window.location.href);
  }

  function checkResponseGuard(statusCode: number | undefined, responseUrl: string): void {
    const reason = detectGuardReason(
      statusCode,
      responseUrl,
      window.location.pathname,
      window.location.href,
    );
    if (!reason) return;
    const reportUrl =
      reason === 'rate_limit_429' || detectGuardReasonFromUrl(responseUrl) !== null
        ? responseUrl || window.location.href
        : window.location.href;
    emitGuardIfNeeded(
      reason,
      reportUrl,
      statusCode && statusCode > 0 ? statusCode : undefined,
    );
  }

  function flushBatch(): void {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (pendingBatch.length === 0) return;

    const itemsToEmit = pendingBatch;
    const pageUrl = pendingPageUrl;
    pendingBatch = [];

    postToBridge({
      channel: WINDOW_BRIDGE_CHANNEL,
      type: 'MEDIA_CAPTURED',
      items: itemsToEmit,
      pageUrl,
    });
  }

  function enqueueCapturedItems(
    items: MediaItem[],
    pageUrl: string,
    forceEmit = false,
  ): void {
    if (!items.length) return;

    if (pageUrl !== pendingPageUrl && pendingBatch.length > 0) {
      flushBatch();
    }
    pendingPageUrl = pageUrl;

    const freshOrUpgraded: MediaItem[] = [];
    for (const item of items) {
      const key = `${item.type}:${item.id}`;
      const fp = buildItemFingerprint(item);
      if (!forceEmit && seenFingerprints.get(key) === fp) {
        continue;
      }
      if (seenFingerprints.size >= MAX_SEEN_FINGERPRINTS) {
        seenFingerprints.clear();
      }
      seenFingerprints.set(key, fp);
      freshOrUpgraded.push(item);
    }

    if (!freshOrUpgraded.length) return;

    pendingBatch = mergeMediaItems(pendingBatch, freshOrUpgraded).items;

    if (pendingBatch.length >= MAX_BATCH_SIZE) {
      flushBatch();
      return;
    }

    if (flushTimer === null) {
      flushTimer = setTimeout(flushBatch, BATCH_FLUSH_DELAY_MS);
    }
  }

  function processGraphQLText(text: string, pageUrl: string): void {
    if (!text || text.length < 16) return;
    const payloads = parseGraphQLResponseText(text);
    if (!payloads.length) return;

    const now = Date.now();
    const collected: MediaItem[] = [];
    for (const payload of payloads) {
      const items = extractByPlatform(payload, pageUrl, now);
      if (items.length > 0) {
        collected.push(...items);
      }
    }

    if (collected.length > 0) {
      enqueueCapturedItems(collected, pageUrl);
    }
  }

  function scanHydration(forceEmit = false): void {
    try {
      const currentUrl = window.location.href;
      const isIg = isInstagramHostname(window.location.hostname);
      const items = isIg
        ? parseInstagramHydrationScripts(document, currentUrl, Date.now())
        : parseHydrationScripts(document, currentUrl, Date.now()).map((item) => ({
            ...item,
            platform: item.platform ?? ('facebook' as const),
          }));
      if (items.length > 0) {
        enqueueCapturedItems(items, currentUrl, forceEmit);
      }
    } catch {
      // Never throw into host page
    }
  }

  function handleRouteChange(): void {
    const nextUrl = window.location.href;
    if (nextUrl === lastUrl) return;
    lastUrl = nextUrl;

    postToBridge({
      channel: WINDOW_BRIDGE_CHANNEL,
      type: 'CONTEXT_UPDATED',
      url: nextUrl,
      title: document.title,
    });

    checkLocationGuard();

    // Re-scan hydration scripts shortly after SPA route transitions
    setTimeout(() => scanHydration(false), 350);
    setTimeout(() => scanHydration(false), 1400);
  }

  // 1. Hook window.fetch
  if (typeof window.fetch === 'function') {
    const originalFetch = window.fetch;
    window.fetch = function patchedFetch(
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      const requestUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : typeof Request !== 'undefined' && input instanceof Request
              ? input.url
              : String(input);

      const fetchPromise = originalFetch.call(window, input, init);

      fetchPromise
        .then((response) => {
          try {
            const targetUrl = response.url || requestUrl;
            checkResponseGuard(response.status, targetUrl);

            if (!isTargetApiUrl(targetUrl) && !isTargetApiUrl(requestUrl)) {
              return;
            }
            const cloned = response.clone();
            const capturePageUrl = window.location.href;
            void cloned
              .text()
              .then((text) => {
                processGraphQLText(text, capturePageUrl);
              })
              .catch(() => {
                // Ignore stream read errors
              });
          } catch {
            // Never disrupt page fetch
          }
        })
        .catch(() => {
          // Let original promise rejection propagate untouched
        });

      return fetchPromise;
    };
  }

  // 2. Hook XMLHttpRequest.prototype.open & send
  if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
    const xhrMetaMap = new WeakMap<XMLHttpRequest, XhrMeta>();
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function patchedOpen(
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      _async?: boolean,
      _username?: string | null,
      _password?: string | null,
    ): void {
      try {
        xhrMetaMap.set(this, {
          method: String(method || 'GET').toUpperCase(),
          url: String(url),
        });
      } catch {
        // Ignore
      }

      Reflect.apply(originalOpen, this, arguments);
    };

    XMLHttpRequest.prototype.send = function patchedSend(
      this: XMLHttpRequest,
      body?: Document | XMLHttpRequestBodyInit | null,
    ): void {
      const meta = xhrMetaMap.get(this);

      this.addEventListener('load', () => {
        try {
          const effectiveUrl = this.responseURL || meta?.url;
          checkResponseGuard(this.status, effectiveUrl || window.location.href);

          if (!isTargetApiUrl(effectiveUrl)) return;

          const capturePageUrl = window.location.href;
          if (this.responseType === '' || this.responseType === 'text') {
            if (typeof this.responseText === 'string') {
              processGraphQLText(this.responseText, capturePageUrl);
            }
          } else if (
            this.responseType === 'json' &&
            this.response &&
            typeof this.response === 'object'
          ) {
            const items = extractByPlatform(this.response, capturePageUrl, Date.now());
            if (items.length > 0) {
              enqueueCapturedItems(items, capturePageUrl);
            }
          }
        } catch {
          // Never disrupt host XHR callbacks
        }
      });

      originalSend.call(this, body ?? null);
    };
  }

  // 3. Hook SPA navigation (pushState / replaceState / popstate)
  if (typeof history !== 'undefined') {
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;

    if (typeof origPushState === 'function') {
      history.pushState = function patchedPushState(): void {
        Reflect.apply(origPushState, this, arguments);
        handleRouteChange();
      };
    }

    if (typeof origReplaceState === 'function') {
      history.replaceState = function patchedReplaceState(): void {
        Reflect.apply(origReplaceState, this, arguments);
        handleRouteChange();
      };
    }
  }

  window.addEventListener('popstate', handleRouteChange);

  // 4. Listen for Content Script bridge requests
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return;
    const data = event.data as Partial<WindowBridgeMessage> | null;
    if (!data || data.channel !== WINDOW_BRIDGE_CHANNEL) return;

    if (data.type === 'REQUEST_REFRESH_CAPTURE') {
      scanHydration(true);
    }
  });

  // 5. Hydration scan lifecycle (since interceptor runs at document_start)
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        scanHydration(false);
        setTimeout(() => scanHydration(false), 600);
      },
      { once: true },
    );
    window.addEventListener(
      'load',
      () => {
        scanHydration(false);
      },
      { once: true },
    );
  } else {
    scanHydration(false);
    if (document.readyState === 'interactive') {
      window.addEventListener(
        'load',
        () => {
          scanHydration(false);
        },
        { once: true },
      );
    }
  }

  // 6. Check startup location for checkpoint/login wall and announce readiness
  checkLocationGuard();
  postToBridge({
    channel: WINDOW_BRIDGE_CHANNEL,
    type: 'INTERCEPTOR_READY',
    version: INTERCEPTOR_VERSION,
  });
})();
