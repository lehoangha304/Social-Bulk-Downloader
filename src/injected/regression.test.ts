import { afterEach, describe, expect, it, vi } from 'vitest';
import { WINDOW_BRIDGE_CHANNEL, type WindowBridgeMessage } from '@shared/types';
import fbAlbumStoryFixture from './fixtures/facebook-album-story.json';
import igReelCarouselStoryFixture from './fixtures/instagram-reel-carousel-story.json';
import { extractMediaFromPayload } from './parser';
import { extractInstagramMediaFromPayload } from './ig-parser';
import {
  detectGuardReason,
  detectGuardReasonFromPathname,
  getPlatformFromHostname,
  isTargetApiUrl,
} from './interceptor';

describe('v1.2.0 anonymized regression fixtures', () => {
  it('extracts Facebook album photos, story photo/video, and DASH reel end-to-end without leaking context', () => {
    const items = extractMediaFromPayload(fbAlbumStoryFixture, {
      pageUrl: 'https://www.facebook.com/DemoStudio/media/set/?set=a.900100100100',
      discoveredAt: 1740100000000,
    });

    expect(items).toHaveLength(5);

    const albumPhoto1 = items.find((i) => i.id === '101001001001');
    const albumPhoto2 = items.find((i) => i.id === '101001001002');
    const storyPhoto = items.find((i) => i.id === '202002002001');
    const storyVideo = items.find((i) => i.id === '202002002002');
    const dashReel = items.find((i) => i.id === '303003003001');

    expect(albumPhoto1).toMatchObject({
      type: 'photo',
      albumName: 'Coastal Architecture 2026',
      url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/album_photo_1_viewer.jpg?_nc_cat=1&oh=demo1v',
      thumbnailUrl: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/s320x320/album_photo_1_thumb.jpg?_nc_cat=1&oh=demo1t',
      width: 2048,
      height: 1536,
    });
    expect(albumPhoto1?.isStory).toBeUndefined();

    expect(albumPhoto2).toMatchObject({
      type: 'photo',
      albumName: 'Coastal Architecture 2026',
      url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/album_photo_2_full.jpg?_nc_cat=2&oh=demo2f',
    });
    expect(albumPhoto2?.isStory).toBeUndefined();

    expect(storyPhoto).toMatchObject({
      type: 'photo',
      isStory: true,
      url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/story_photo_1.jpg?oh=storyp1',
    });
    expect(storyPhoto?.albumName).toBeUndefined();

    expect(storyVideo).toMatchObject({
      type: 'video',
      isStory: true,
      hdUrl: 'https://video.xx.fbcdn.net/v/t42.1790-2/story_video_hd.mp4?oh=svhd',
      sdUrl: 'https://video.xx.fbcdn.net/v/t42.1790-2/story_video_sd.mp4?oh=svsd',
      durationSec: 14.8,
    });
    expect(storyVideo?.albumName).toBeUndefined();

    expect(dashReel).toMatchObject({
      type: 'reel',
      needsMux: true,
      sdUrl: 'https://video.xx.fbcdn.net/v/t42.1790-2/reel_sd.mp4?oh=rsd',
      dashVideoUrl: 'https://video.xx.fbcdn.net/v/t42.1790-2/reel_1080_video.mp4?oh=rv&oe=1',
      dashAudioUrl: 'https://video.xx.fbcdn.net/v/t42.1790-2/reel_audio.mp4?oh=ra&oe=1',
      width: 1080,
      height: 1920,
      durationSec: 22.5,
      authorName: 'Demo Studio',
      caption: 'Sunset drone flyover',
    });
    expect(dashReel?.isStory).toBeUndefined();
    expect(dashReel?.albumName).toBeUndefined();
  });

  it('extracts Instagram reel, 3-slide mixed carousel, and highlight story end-to-end without leaking context', () => {
    const items = extractInstagramMediaFromPayload(igReelCarouselStoryFixture, {
      pageUrl: 'https://www.instagram.com/anon_traveler/',
      discoveredAt: 1740150000000,
    });

    expect(items).toHaveLength(6);

    const reel = items.find((i) => i.id === '401001001001');
    expect(reel).toMatchObject({
      platform: 'instagram',
      type: 'reel',
      shortcode: 'C9DemoReel1',
      needsMux: true,
      hdUrl: 'https://scontent.cdninstagram.com/v/t50.2886-16/reel_720.mp4?oh=rv720',
      dashVideoUrl: 'https://scontent.cdninstagram.com/v/t50.2886-16/reel_dash_1080.mp4?a=1&b=2',
      dashAudioUrl: 'https://scontent.cdninstagram.com/v/t50.2886-16/reel_dash_audio.mp4?a=1&b=2',
      durationSec: 18.2,
    });
    expect(reel?.isStory).toBeUndefined();
    expect(reel?.albumName).toBeUndefined();

    const slides = items
      .filter((i) => i.shortcode === 'C9DemoCaro1')
      .sort((a, b) => (a.slideIndex ?? 0) - (b.slideIndex ?? 0));
    expect(slides).toHaveLength(3);
    expect(slides.map((s) => `${s.slideIndex}:${s.type}`)).toEqual([
      '1:photo',
      '2:video',
      '3:photo',
    ]);
    expect(slides[0].url).toBe(
      'https://scontent.cdninstagram.com/v/t51.2885-15/caro_slide1_1440.jpg',
    );
    expect(slides[1].url).toBe(
      'https://scontent.cdninstagram.com/v/t50.2886-16/caro_slide2_hd.mp4',
    );
    expect(slides.every((s) => s.isStory === undefined && s.albumName === undefined)).toBe(true);
    expect(items.some((i) => i.url.includes('caro_parent_cover.jpg'))).toBe(false);
    expect(items.some((i) => i.url.includes('highlight_cover.jpg'))).toBe(false);

    const storyPhoto = items.find((i) => i.id === '403003003001');
    const storyVideo = items.find((i) => i.id === '403003003002');
    expect(storyPhoto).toMatchObject({
      type: 'photo',
      isStory: true,
      albumName: 'Kyoto Autumn',
      url: 'https://scontent.cdninstagram.com/v/t51.2885-15/story_highlight_photo_1080.jpg',
    });
    expect(storyVideo).toMatchObject({
      type: 'video',
      isStory: true,
      albumName: 'Kyoto Autumn',
      needsMux: true,
      dashVideoUrl: 'https://scontent.cdninstagram.com/v/t50.2886-16/story_dash_1080.mp4?oh=sdv',
      dashAudioUrl: 'https://scontent.cdninstagram.com/v/t50.2886-16/story_dash_audio.mp4?oh=sda',
    });
  });
});

describe('interceptor API routing & guard detection', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('allows /api/v1/feed/reels_media/ in isTargetApiUrl and resolves platform from hostname', () => {
    expect(isTargetApiUrl('https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=123')).toBe(
      true,
    );
    expect(isTargetApiUrl('/i/api/v1/feed/reels_media/')).toBe(true);
    expect(isTargetApiUrl('https://www.facebook.com/api/graphql/')).toBe(true);
    expect(isTargetApiUrl('https://www.instagram.com/static/bundles/main.js')).toBe(false);

    expect(getPlatformFromHostname('www.instagram.com')).toBe('instagram');
    expect(getPlatformFromHostname('www.facebook.com')).toBe('facebook');
  });

  it('detects 429, /checkpoint/, /accounts/login/, and /login.php without false positives on normal pages', () => {
    expect(
      detectGuardReason(429, 'https://www.instagram.com/api/v1/feed/reels_media/', '/creator/'),
    ).toBe('rate_limit_429');
    expect(
      detectGuardReason(200, 'https://www.facebook.com/checkpoint/828281030927956/', '/DemoPage/'),
    ).toBe('checkpoint');
    expect(
      detectGuardReason(
        200,
        'https://www.instagram.com/accounts/login/?next=%2Fcreator%2F',
        '/creator/',
      ),
    ).toBe('login_wall');
    expect(
      detectGuardReason(200, 'https://www.facebook.com/login.php?next=https%3A%2F%2Ffb.com', '/'),
    ).toBe('login_wall');

    // Normal logged-in page with query param or non-login path must NOT false-positive
    expect(
      detectGuardReason(
        200,
        'https://www.facebook.com/api/graphql/?next=/login',
        '/DemoPage/photos',
      ),
    ).toBeNull();
    expect(detectGuardReasonFromPathname('/DemoPage/photos')).toBeNull();
    expect(detectGuardReasonFromPathname('/accounts/login/')).toBe('login_wall');
    expect(detectGuardReasonFromPathname('/checkpoint/')).toBe('checkpoint');
  });

  it('emits throttled GUARD_TRIGGERED bridge events on SPA route transitions to /checkpoint/ or /accounts/login/', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T06:00:00Z'));

    const postSpy = vi.spyOn(window, 'postMessage');

    window.history.pushState({}, '', '/checkpoint/12345/');
    const checkpointMsgs = postSpy.mock.calls
      .map((call) => call[0] as WindowBridgeMessage)
      .filter((m) => m?.channel === WINDOW_BRIDGE_CHANNEL && m.type === 'GUARD_TRIGGERED');

    expect(checkpointMsgs.some((m) => m.type === 'GUARD_TRIGGERED' && m.reason === 'checkpoint')).toBe(
      true,
    );

    postSpy.mockClear();
    // Same reason within 10s must be throttled
    window.history.pushState({}, '', '/checkpoint/99999/');
    const throttledMsgs = postSpy.mock.calls
      .map((call) => call[0] as WindowBridgeMessage)
      .filter((m) => m?.channel === WINDOW_BRIDGE_CHANNEL && m.type === 'GUARD_TRIGGERED');
    expect(throttledMsgs).toHaveLength(0);

    // Different reason (/accounts/login/) emits immediately, then after 10s emits again
    window.history.pushState({}, '', '/accounts/login/');
    const loginMsgs = postSpy.mock.calls
      .map((call) => call[0] as WindowBridgeMessage)
      .filter((m) => m?.channel === WINDOW_BRIDGE_CHANNEL && m.type === 'GUARD_TRIGGERED');
    expect(loginMsgs).toHaveLength(1);
    expect(loginMsgs[0]).toMatchObject({
      channel: WINDOW_BRIDGE_CHANNEL,
      type: 'GUARD_TRIGGERED',
      reason: 'login_wall',
    });

    // Advance 11s and revisit /checkpoint/
    vi.advanceTimersByTime(11_000);
    postSpy.mockClear();
    window.history.pushState({}, '', '/checkpoint/after-cooldown/');
    const afterCooldown = postSpy.mock.calls
      .map((call) => call[0] as WindowBridgeMessage)
      .filter((m) => m?.channel === WINDOW_BRIDGE_CHANNEL && m.type === 'GUARD_TRIGGERED');
    expect(afterCooldown).toHaveLength(1);
    expect(afterCooldown[0]).toMatchObject({
      type: 'GUARD_TRIGGERED',
      reason: 'checkpoint',
    });

    // Restore clean path
    window.history.pushState({}, '', '/');
  });

  it('intercepts fetch 429 and XHR /login.php redirects to emit GUARD_TRIGGERED', async () => {
    vi.resetModules();
    delete (window as unknown as Record<string, unknown>).__FB_BULK_DOWNLOADER_INTERCEPTOR_ACTIVE__;

    const mockFetch = vi.fn().mockResolvedValue({
      status: 429,
      url: 'https://www.instagram.com/api/v1/feed/reels_media/',
      clone: () => ({
        text: async () => '{}',
      }),
    });
    const origFetch = window.fetch;
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    window.fetch = mockFetch as unknown as typeof window.fetch;
    XMLHttpRequest.prototype.open = vi.fn() as unknown as typeof XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.send = function fakeSend(this: XMLHttpRequest) {
      Object.defineProperty(this, 'status', { value: 200, configurable: true });
      Object.defineProperty(this, 'responseURL', {
        value: 'https://www.facebook.com/login.php?next=%2Fpage',
        configurable: true,
      });
      this.dispatchEvent(new Event('load'));
    };

    try {
      await import('./interceptor');
      const postSpy = vi.spyOn(window, 'postMessage');

      await window.fetch('https://www.instagram.com/api/v1/feed/reels_media/');
      await new Promise((r) => setTimeout(r, 0));

      const xhr = new XMLHttpRequest();
      xhr.open('GET', 'https://www.facebook.com/api/graphql/');
      xhr.send();

      const guardMsgs = postSpy.mock.calls
        .map((call) => call[0] as WindowBridgeMessage)
        .filter((m) => m?.channel === WINDOW_BRIDGE_CHANNEL && m.type === 'GUARD_TRIGGERED');

      expect(guardMsgs.some((m) => m.type === 'GUARD_TRIGGERED' && m.reason === 'rate_limit_429' && m.statusCode === 429)).toBe(true);
      expect(guardMsgs.some((m) => m.type === 'GUARD_TRIGGERED' && m.reason === 'login_wall')).toBe(true);
    } finally {
      window.fetch = origFetch;
      XMLHttpRequest.prototype.open = origOpen;
      XMLHttpRequest.prototype.send = origSend;
      delete (window as unknown as Record<string, unknown>).__FB_BULK_DOWNLOADER_INTERCEPTOR_ACTIVE__;
    }
  });
});
