import type { PageContext, Platform, RuntimeMessage, RuntimeResponse } from '@shared/types';

export const THEME_STORAGE_KEY = 'fb_bd_theme';
export const BATCH_TIP_STORAGE_KEY = 'fb_bd_batch_tip_seen';
export type ThemeMode = 'light' | 'dark';

export async function sendRuntimeMessage<T = unknown>(
  message: RuntimeMessage,
): Promise<RuntimeResponse<T>> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false, error: 'Chrome runtime unavailable' };
  }
  try {
    const response = (await chrome.runtime.sendMessage(message)) as RuntimeResponse<T> | undefined;
    if (!response) {
      return { ok: false, error: 'Empty response from background worker' };
    }
    return response;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function getActiveTabId(): Promise<number | undefined> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
    return undefined;
  }
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0]?.id;
  } catch {
    return undefined;
  }
}

export function formatDuration(seconds?: number): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string | null {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimestamp(epochMs: number, language: 'vi' | 'en'): string {
  if (!epochMs) return '—';
  try {
    return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toLocaleString();
  }
}

/**
 * Builds a direct Facebook URL for switching the current Profile/Page/Group
 * to its Photos, Videos, or Reels tab. Returns null when not on a navigable entity.
 */
export function buildFacebookTabUrl(
  pageContext: PageContext | null,
  target: 'photos' | 'videos' | 'reels',
): string | null {
  if (!pageContext?.isFacebook || !pageContext.url) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(pageContext.url);
  } catch {
    return null;
  }

  const origin = `${parsed.protocol}//${parsed.hostname}`;
  const parts = parsed.pathname.split('/').filter(Boolean);
  const first = parts[0]?.toLowerCase() ?? '';

  if (first === 'profile.php') {
    const id = parsed.searchParams.get('id');
    if (!id) return null;
    return `${origin}/profile.php?id=${encodeURIComponent(id)}&sk=${target}`;
  }

  if (first === 'groups' && parts[1]) {
    const groupSegment = target === 'photos' ? 'media' : target;
    return `${origin}/groups/${encodeURIComponent(parts[1])}/${groupSegment}`;
  }

  if (first === 'pages' && parts[1]) {
    const base = parts[2]
      ? `${origin}/pages/${encodeURIComponent(parts[1])}/${encodeURIComponent(parts[2])}`
      : `${origin}/pages/${encodeURIComponent(parts[1])}`;
    return `${base}/${target}`;
  }

  const nonEntityRoots = new Set([
    '',
    'watch',
    'reel',
    'reels',
    'photo',
    'photo.php',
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
    'search',
    'hashtag',
    'ads',
  ]);

  if (parts[0] && !nonEntityRoots.has(first)) {
    return `${origin}/${encodeURIComponent(parts[0])}/${target}`;
  }

  return null;
}

/**
 * Builds a direct Instagram URL for switching the current Profile
 * to its Posts, Reels, or Tagged tab. Returns null when not on a user profile.
 */
export function buildInstagramTabUrl(
  pageContext: PageContext | null,
  target: 'posts' | 'reels' | 'tagged',
): string | null {
  if (!pageContext?.isInstagram || !pageContext.url) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(pageContext.url);
  } catch {
    return null;
  }

  const origin = `${parsed.protocol}//${parsed.hostname}`;
  const parts = parsed.pathname.split('/').filter(Boolean);
  const first = parts[0]?.toLowerCase() ?? '';

  const nonEntityRoots = new Set([
    '',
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

  if (!parts[0] || nonEntityRoots.has(first)) {
    return null;
  }

  const username = encodeURIComponent(parts[0]);
  if (target === 'posts') {
    return `${origin}/${username}/`;
  }
  return `${origin}/${username}/${target}/`;
}

export function buildTikTokProfileUrl(pageContext: PageContext | null): string | null {
  if ((!pageContext?.isTikTok && pageContext?.platform !== 'tiktok') || !pageContext.url) {
    return null;
  }

  try {
    const parsed = new URL(pageContext.url);
    const parts = parsed.pathname
      .split('/')
      .map((p) => decodeURIComponent(p))
      .filter(Boolean);
    if (parts[0]?.startsWith('@') && parts[0].length > 1) {
      const username = parts[0].slice(1);
      return `https://www.tiktok.com/@${encodeURIComponent(username)}`;
    }
  } catch {
    return null;
  }

  return null;
}

export function inferPlatformFromUrl(url: string): Platform {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (
      host === 'instagram.com' ||
      host.endsWith('.instagram.com') ||
      host === 'instagr.am' ||
      host.endsWith('.instagr.am')
    ) {
      return 'instagram';
    }
    if (
      host === 'tiktok.com' ||
      host.endsWith('.tiktok.com') ||
      host === 'vm.tiktok.com' ||
      host === 'vt.tiktok.com'
    ) {
      return 'tiktok';
    }
  } catch {
    // Fallback to facebook
  }
  return 'facebook';
}

export function truncateUrl(url: string, maxLength = 44): string {
  const cleaned = url.replace(/^https?:\/\/(www\.)?/i, '');
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxLength - 1)}…`;
}
