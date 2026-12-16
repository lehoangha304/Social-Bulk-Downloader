import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WINDOW_BRIDGE_CHANNEL,
  type ExtensionSettings,
  type MediaItem,
  type PageContext,
  type RuntimeMessage,
  type ScanFilter,
  type ScanStatus,
} from '@shared/types';
import { createDefaultSettings } from '@shared/utils';
import {
  AutoScrollController,
  filterMediaItems,
  parseDateFilterBound,
} from './auto-scroll';
import { ContentController } from './content';
import {
  extractPhotoIdFromUrl,
  extractTikTokIdFromUrl,
  extractVideoIdFromUrl,
  InlineButtonManager,
  isLikelyAvatarOrIcon,
} from './inline-buttons';

function makeItem(overrides: Partial<MediaItem> & { id: string }): MediaItem {
  return {
    type: 'photo',
    pageKey: 'natgeo',
    url: `https://scontent.fbcdn.net/${overrides.id}.jpg`,
    discoveredAt: new Date(2026, 5, 15, 12, 0, 0).getTime(),
    source: 'network',
    ...overrides,
  };
}

function makeContext(overrides?: Partial<PageContext>): PageContext {
  return {
    tabId: 1,
    url: 'https://www.facebook.com/natgeo/photos',
    pageKey: 'natgeo',
    pageName: 'National Geographic',
    tabType: 'photos',
    isFacebook: true,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeFilter(overrides?: Partial<ScanFilter>): ScanFilter {
  return {
    mediaTypes: ['photo', 'video', 'reel'],
    skipDownloaded: false,
    ...overrides,
  };
}

describe('filterMediaItems', () => {
  it('filters by mediaTypes, skipDownloaded, min dimensions, date range, and maxItems', () => {
    const items: MediaItem[] = [
      makeItem({
        id: 'p1',
        type: 'photo',
        createdAt: new Date(2026, 5, 10, 10, 0, 0).getTime(),
        width: 1200,
        height: 900,
      }),
      makeItem({
        id: 'p2',
        type: 'photo',
        createdAt: new Date(2026, 5, 12, 10, 0, 0).getTime(),
        alreadyDownloaded: true,
      }),
      makeItem({
        id: 'v1',
        type: 'video',
        createdAt: new Date(2026, 5, 15, 18, 0, 0).getTime(),
        width: 1920,
        height: 1080,
      }),
      makeItem({
        id: 'r1',
        type: 'reel',
        createdAt: new Date(2026, 5, 20, 8, 0, 0).getTime(),
      }),
      makeItem({
        id: 'p3_old',
        type: 'photo',
        createdAt: new Date(2026, 4, 1, 8, 0, 0).getTime(),
      }),
      makeItem({
        id: 'p4_small',
        type: 'photo',
        createdAt: new Date(2026, 5, 16, 8, 0, 0).getTime(),
        width: 100,
        height: 100,
      }),
    ];

    const filtered = filterMediaItems(
      items,
      makeFilter({
        mediaTypes: ['photo', 'video'],
        skipDownloaded: true,
        minWidth: 500,
        dateFrom: '2026-06-10',
        dateTo: '2026-06-18',
      }),
      new Set(['v1']),
    );

    expect(filtered.map((i) => i.id)).toEqual(['p1']);
  });

  it('caps results at filter.maxItems', () => {
    const items = Array.from({ length: 10 }, (_, idx) =>
      makeItem({ id: `item_${idx}` }),
    );
    const filtered = filterMediaItems(items, makeFilter({ maxItems: 3 }));
    expect(filtered).toHaveLength(3);
    expect(filtered.map((i) => i.id)).toEqual(['item_0', 'item_1', 'item_2']);
  });

  it('parses local date boundaries accurately', () => {
    const start = parseDateFilterBound('2026-06-15', false);
    const end = parseDateFilterBound('2026-06-15', true);
    expect(start).toBe(new Date(2026, 5, 15, 0, 0, 0, 0).getTime());
    expect(end).toBe(new Date(2026, 5, 15, 23, 59, 59, 999).getTime());
  });

  it('enforces minWidth, minHeight, and minDurationSec (videos/reels only)', () => {
    const items: MediaItem[] = [
      makeItem({ id: 'p_ok', type: 'photo', width: 1080, height: 1080 }),
      makeItem({ id: 'p_short_w', type: 'photo', width: 700, height: 1080 }),
      makeItem({ id: 'p_short_h', type: 'photo', width: 1080, height: 600 }),
      makeItem({ id: 'p_nodim', type: 'photo' }),
      makeItem({
        id: 'v_short',
        type: 'video',
        width: 1280,
        height: 720,
        durationSec: 4.5,
      }),
      makeItem({
        id: 'v_ok',
        type: 'video',
        width: 1280,
        height: 720,
        durationSec: 15,
      }),
      makeItem({
        id: 'r_short',
        type: 'reel',
        width: 1080,
        height: 1920,
        durationSec: 9,
      }),
      makeItem({
        id: 'r_ok',
        type: 'reel',
        width: 1080,
        height: 1920,
        durationSec: 30,
      }),
      makeItem({
        id: 'v_nodur',
        type: 'video',
        width: 1280,
        height: 720,
      }),
    ];

    const filtered = filterMediaItems(
      items,
      makeFilter({
        minWidth: 720,
        minHeight: 720,
        minDurationSec: 10,
      }),
    );

    expect(filtered.map((i) => i.id)).toEqual([
      'p_ok',
      'p_nodim',
      'v_ok',
      'r_ok',
      'v_nodur',
    ]);
  });

  it('allows TikTok audio items regardless of minDurationSec and filters by mediaTypes', () => {
    const items: MediaItem[] = [
      makeItem({
        id: 'tt_v_short',
        platform: 'tiktok',
        type: 'video',
        durationSec: 8,
        url: 'https://v16.tiktokcdn.com/video_short.mp4',
      }),
      makeItem({
        id: 'tt_v_long',
        platform: 'tiktok',
        type: 'video',
        durationSec: 45,
        url: 'https://v16.tiktokcdn.com/video_long.mp4',
      }),
      makeItem({
        id: 'tt_audio_short',
        platform: 'tiktok',
        type: 'audio',
        durationSec: 12,
        url: 'https://sf16-ies-music-va.tiktokcdn.com/sound.mp3',
        musicTitle: 'Original Sound',
      }),
      makeItem({
        id: 'tt_photo',
        platform: 'tiktok',
        type: 'photo',
        url: 'https://p16-sign.tiktokcdn-us.com/slide1.jpg',
      }),
    ];

    const withAudio = filterMediaItems(
      items,
      makeFilter({
        mediaTypes: ['photo', 'video', 'reel', 'audio'],
        minDurationSec: 20,
      }),
    );
    expect(withAudio.map((i) => i.id)).toEqual([
      'tt_v_long',
      'tt_audio_short',
      'tt_photo',
    ]);

    const withoutAudio = filterMediaItems(
      items,
      makeFilter({
        mediaTypes: ['photo', 'video'],
        minDurationSec: 20,
      }),
    );
    expect(withoutAudio.map((i) => i.id)).toEqual(['tt_v_long', 'tt_photo']);
  });
});

describe('AutoScrollController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('completes when scrollHeight and discoveredCount remain stagnant', () => {
    const statuses: ScanStatus[] = [];
    const scrollCalls: number[] = [];

    const controller = new AutoScrollController({
      onStatusChange: (s) => statuses.push(s),
      scrollBy: (dy) => scrollCalls.push(dy),
      getScrollHeight: () => 2000,
      getViewportHeight: () => 1000,
      random: () => 0.5, // neutral jitter (1.0x) and 85% scroll height
      maxStagnantScrolls: 4,
    });

    const settings: ExtensionSettings = createDefaultSettings({
      scrollDelayMs: 1000,
      maxAutoScrolls: 0,
    });

    controller.start(makeFilter(), settings, makeContext(), []);
    expect(controller.getStatus().state).toBe('scanning');

    // Advance through 4 stagnant scroll intervals
    vi.advanceTimersByTime(4000);

    expect(scrollCalls).toHaveLength(4);
    expect(scrollCalls[0]).toBe(850);
    expect(controller.getStatus().state).toBe('completed');
    expect(controller.getStatus().stagnantScrolls).toBe(4);
    expect(statuses.at(-1)?.state).toBe('completed');
  });

  it('resets stagnantScrolls when height or items grow, then stops at maxItems cutoff', () => {
    const statuses: ScanStatus[] = [];
    let scrollHeight = 2000;

    const controller = new AutoScrollController({
      onStatusChange: (s) => statuses.push(s),
      scrollBy: () => {},
      getScrollHeight: () => scrollHeight,
      getViewportHeight: () => 800,
      random: () => 0.5,
      maxStagnantScrolls: 3,
    });

    const settings = createDefaultSettings({ scrollDelayMs: 1000 });
    controller.start(
      makeFilter({ maxItems: 3 }),
      settings,
      makeContext(),
      [makeItem({ id: '1' })],
    );

    // 2 stagnant scrolls -> stagnantScrolls = 2
    vi.advanceTimersByTime(2000);
    expect(controller.getStatus().stagnantScrolls).toBe(2);
    expect(controller.getStatus().state).toBe('scanning');

    // New height + 1 more item arrives -> resets stagnantScrolls to 0
    scrollHeight = 3200;
    const twoItems = [makeItem({ id: '1' }), makeItem({ id: '2' })];
    controller.onItemsUpdated(twoItems, [twoItems[1]]);
    expect(controller.getStatus().stagnantScrolls).toBe(0);
    expect(controller.getStatus().discoveredCount).toBe(2);

    // 3rd matching item arrives -> immediately reaches maxItems (3) and completes
    const threeItems = [...twoItems, makeItem({ id: '3' })];
    controller.onItemsUpdated(threeItems, [threeItems[2]]);
    expect(controller.getStatus().state).toBe('completed');
    expect(statuses.at(-1)?.state).toBe('completed');
  });

  it('handles pause, resume, and stop state transitions without extra scrolls while paused', () => {
    const scrollCalls: number[] = [];
    const controller = new AutoScrollController({
      onStatusChange: () => {},
      scrollBy: (dy) => scrollCalls.push(dy),
      getScrollHeight: () => 5000,
      getViewportHeight: () => 1000,
      random: () => 0.5,
    });

    const settings = createDefaultSettings({ scrollDelayMs: 1000 });
    controller.start(makeFilter(), settings, makeContext());

    vi.advanceTimersByTime(1000);
    expect(scrollCalls).toHaveLength(1);

    controller.pause();
    expect(controller.getStatus().state).toBe('paused');

    vi.advanceTimersByTime(5000);
    expect(scrollCalls).toHaveLength(1);

    controller.resume();
    expect(controller.getStatus().state).toBe('scanning');

    vi.advanceTimersByTime(1000);
    expect(scrollCalls).toHaveLength(2);

    controller.stop();
    expect(controller.getStatus().state).toBe('stopped');

    vi.advanceTimersByTime(5000);
    expect(scrollCalls).toHaveLength(2);
  });

  it('enforces maxAutoScrolls and micro-pause cadence', () => {
    let height = 1000;
    const scrollCalls: number[] = [];
    const controller = new AutoScrollController({
      onStatusChange: () => {},
      scrollBy: (dy) => {
        scrollCalls.push(dy);
        height += 1000;
      },
      getScrollHeight: () => height,
      getViewportHeight: () => 1000,
      random: () => 0.5,
      microPauseEvery: 2,
      microPauseDurationMs: 3000,
    });

    const settings = createDefaultSettings({
      scrollDelayMs: 1000,
      maxAutoScrolls: 3,
    });

    controller.start(makeFilter(), settings, makeContext());

    // Scroll 1 at 1000ms
    vi.advanceTimersByTime(1000);
    expect(scrollCalls).toHaveLength(1);

    // Scroll 2 at +1000ms (total 2000ms) -> triggers micro-pause for scroll 3 (1000 + 3000 = 4000ms)
    vi.advanceTimersByTime(1000);
    expect(scrollCalls).toHaveLength(2);

    // After 2000ms more, scroll 3 has NOT fired yet due to micro-pause
    vi.advanceTimersByTime(2000);
    expect(scrollCalls).toHaveLength(2);

    // After another 2000ms (total 4000ms since scroll 2), scroll 3 fires and hits maxAutoScrolls = 3
    vi.advanceTimersByTime(2000);
    expect(scrollCalls).toHaveLength(3);
    expect(controller.getStatus().state).toBe('completed');
  });

  it('stops cleanly on chronological feeds when consecutive batches are older than dateFrom', () => {
    let height = 2000;
    const controller = new AutoScrollController({
      onStatusChange: () => {},
      scrollBy: () => {
        height += 500;
      },
      getScrollHeight: () => height,
      getViewportHeight: () => 800,
      random: () => 0.5,
      earlyStopConsecutiveCycles: 2,
    });

    const settings = createDefaultSettings({ scrollDelayMs: 1000 });
    controller.start(
      makeFilter({ dateFrom: '2026-06-15' }),
      settings,
      makeContext({ tabType: 'photos' }),
    );

    // Cycle 1: older item arrives before scroll 1 evaluates cycle
    const old1 = makeItem({
      id: 'old_1',
      createdAt: new Date(2026, 5, 1, 10, 0, 0).getTime(),
    });
    controller.onItemsUpdated([old1], [old1]);
    vi.advanceTimersByTime(1000);
    expect(controller.getStatus().state).toBe('scanning');

    // Cycle 2: another older item arrives before scroll 2 evaluates cycle -> completes
    const old2 = makeItem({
      id: 'old_2',
      createdAt: new Date(2026, 4, 28, 10, 0, 0).getTime(),
    });
    controller.onItemsUpdated([old1, old2], [old2]);
    vi.advanceTimersByTime(1000);
    expect(controller.getStatus().state).toBe('completed');
  });

  it('resets state on navigation', () => {
    const controller = new AutoScrollController({
      onStatusChange: () => {},
      scrollBy: () => {},
      getScrollHeight: () => 2000,
      getViewportHeight: () => 800,
      random: () => 0.5,
    });

    controller.start(
      makeFilter(),
      createDefaultSettings({ scrollDelayMs: 1000 }),
      makeContext({ pageKey: 'page_a' }),
    );
    expect(controller.getStatus().state).toBe('scanning');

    controller.resetForNavigation(makeContext({ pageKey: 'page_b' }));
    expect(controller.getStatus().state).toBe('idle');
    expect(controller.getStatus().pageKey).toBe('page_b');
    expect(controller.getStatus().scrollCount).toBe(0);
  });
});

describe('inline button helpers & attachment', () => {
  it('extracts photo and video IDs from Facebook URLs', () => {
    expect(
      extractPhotoIdFromUrl('https://www.facebook.com/photo/?fbid=1234567890&set=a.11'),
    ).toBe('1234567890');
    expect(
      extractPhotoIdFromUrl('https://www.facebook.com/natgeo/photos/a.12/9876543210/'),
    ).toBe('9876543210');
    expect(
      extractVideoIdFromUrl('https://www.facebook.com/reel/555666777888/'),
    ).toBe('555666777888');
    expect(
      extractVideoIdFromUrl('https://www.facebook.com/natgeo/videos/111222333444/'),
    ).toBe('111222333444');
  });

  it('attaches once per lightbox/video element, prevents propagation, and sends DOWNLOAD_SINGLE', async () => {
    document.body.innerHTML = `
      <div role="dialog">
        <div id="photo-wrap">
          <img src="https://scontent.fbcdn.net/v/t39.30808-6/full_photo.jpg" width="800" height="600" />
        </div>
      </div>
      <div data-video-id="777888999">
        <video poster="https://scontent.fbcdn.net/poster.jpg"></video>
      </div>
    `;

    const photoWrap = document.getElementById('photo-wrap')!;
    const img = photoWrap.querySelector('img')!;
    Object.defineProperty(img, 'naturalWidth', { value: 800 });
    Object.defineProperty(img, 'naturalHeight', { value: 600 });

    const sentItems: MediaItem[] = [];
    const networkVideo = makeItem({
      id: '777888999',
      type: 'reel',
      hdUrl: 'https://video.fbcdn.net/hd_reel.mp4',
      url: 'https://video.fbcdn.net/hd_reel.mp4',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'en',
      getPageContext: () => makeContext(),
      lookupMediaItem: (q) => (q.id === '777888999' ? networkVideo : null),
      sendDownloadSingle: async (item) => {
        sentItems.push(item);
        return { ok: true };
      },
    });

    manager.scanAndAttach();
    manager.scanAndAttach(); // repeated scan must not duplicate

    const buttons = document.querySelectorAll('.fb-bd-inline-btn');
    expect(buttons).toHaveLength(2);
    expect(photoWrap.getAttribute('data-fb-bd-attached')).toBe('1');

    // Verify click stops propagation and dispatches resolved item
    let parentClicked = false;
    photoWrap.addEventListener('click', () => {
      parentClicked = true;
    });

    (buttons[0] as HTMLButtonElement).click();
    (buttons[1] as HTMLButtonElement).click();

    await Promise.resolve();
    await Promise.resolve();

    expect(parentClicked).toBe(false);
    expect(sentItems).toHaveLength(2);
    expect(sentItems[0].type).toBe('photo');
    expect(sentItems[1].id).toBe('777888999');
    expect(sentItems[1].hdUrl).toBe('https://video.fbcdn.net/hd_reel.mp4');

    manager.destroy();
  });

  it('attaches IG Carousel "All" pill button, resolves slides on demand, and calls sendEnqueueDownloads', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <article id="ig-carousel-post">
        <a href="https://www.instagram.com/p/CARO123/">post</a>
        <div id="carousel-wrap">
          <ul>
            <li><img src="https://scontent.cdninstagram.com/slide1.jpg" width="1080" height="1080" /></li>
            <li><img src="https://scontent.cdninstagram.com/slide2.jpg" width="1080" height="1080" /></li>
          </ul>
          <button aria-label="Next"></button>
        </div>
      </article>
    `;

    const imgs = document.querySelectorAll<HTMLImageElement>('#ig-carousel-post img');
    for (const img of imgs) {
      Object.defineProperty(img, 'naturalWidth', { value: 1080 });
      Object.defineProperty(img, 'naturalHeight', { value: 1080 });
    }

    const slideItems: MediaItem[] = [
      makeItem({
        id: 'ig_s1',
        platform: 'instagram',
        shortcode: 'CARO123',
        slideIndex: 1,
        url: 'https://scontent.cdninstagram.com/slide1_hd.jpg',
      }),
      makeItem({
        id: 'ig_s2',
        platform: 'instagram',
        shortcode: 'CARO123',
        slideIndex: 2,
        url: 'https://scontent.cdninstagram.com/slide2_hd.jpg',
      }),
      makeItem({
        id: 'ig_s3',
        platform: 'instagram',
        shortcode: 'CARO123',
        slideIndex: 3,
        type: 'video',
        url: 'https://scontent.cdninstagram.com/slide3_hd.mp4',
      }),
    ];

    let resolvedCount = 0;
    const enqueuedBatches: MediaItem[][] = [];

    const igCtx = makeContext({
      platform: 'instagram',
      isFacebook: false,
      isInstagram: true,
      url: 'https://www.instagram.com/natgeo/',
      pageKey: 'ig_natgeo',
      tabType: 'posts',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'en',
      getPageContext: () => igCtx,
      lookupMediaItem: () => null,
      lookupCarouselSlides: () => (resolvedCount > 0 ? slideItems : []),
      resolveInstagramShortcodeAll: async (shortcode) => {
        expect(shortcode).toBe('CARO123');
        resolvedCount += 1;
        return slideItems;
      },
      sendDownloadSingle: async () => ({ ok: true }),
      sendEnqueueDownloads: async (items) => {
        enqueuedBatches.push(items);
        return { ok: true };
      },
    });

    manager.scanAndAttach();
    manager.scanAndAttach();

    const carouselBtns = document.querySelectorAll<HTMLButtonElement>(
      '[data-fb-bd-carousel-btn="1"]',
    );
    expect(carouselBtns).toHaveLength(1);
    expect(carouselBtns[0].textContent).toContain('All');

    carouselBtns[0].click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(resolvedCount).toBe(1);
    expect(enqueuedBatches).toHaveLength(1);
    expect(enqueuedBatches[0].map((i) => i.id)).toEqual([
      'ig_s1',
      'ig_s2',
      'ig_s3',
    ]);
    expect(carouselBtns[0].textContent).toContain('Queued');

    // After reset timer elapses, button restores idle label with resolved slide count
    vi.advanceTimersByTime(2500);
    expect(carouselBtns[0].textContent).toContain('All (3)');

    manager.destroy();
    vi.useRealTimers();
  });

  it('attaches quick-download button on active Story containers and marks items isStory: true', async () => {
    document.body.innerHTML = `
      <section id="story-viewer">
        <div id="active-story">
          <img src="https://scontent.fbcdn.net/v/story_frame.jpg" width="1080" height="1920" />
        </div>
        <div aria-hidden="true" id="hidden-story">
          <img src="https://scontent.fbcdn.net/v/next_story.jpg" width="1080" height="1920" />
        </div>
      </section>
    `;

    for (const img of document.querySelectorAll<HTMLImageElement>('img')) {
      Object.defineProperty(img, 'naturalWidth', { value: 1080 });
      Object.defineProperty(img, 'naturalHeight', { value: 1920 });
    }

    const sentItems: MediaItem[] = [];
    const storyCtx = makeContext({
      platform: 'facebook',
      url: 'https://www.facebook.com/stories/123456/',
      pageKey: 'stories_123456',
      tabType: 'stories',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'en',
      getPageContext: () => storyCtx,
      lookupMediaItem: () => null,
      sendDownloadSingle: async (item) => {
        sentItems.push(item);
        return { ok: true };
      },
    });

    manager.scanAndAttach();

    const activeBtn = document.querySelector<HTMLButtonElement>(
      '#active-story .fb-bd-inline-btn',
    );
    const hiddenBtn = document.querySelector<HTMLButtonElement>(
      '#hidden-story .fb-bd-inline-btn',
    );
    expect(activeBtn).not.toBeNull();
    expect(hiddenBtn).toBeNull();

    activeBtn!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(sentItems).toHaveLength(1);
    expect(sentItems[0].isStory).toBe(true);

    manager.destroy();
  });

  it('extracts TikTok IDs and allows TikTok CDN photos while skipping small avatars', () => {
    expect(
      extractTikTokIdFromUrl('https://www.tiktok.com/@creator/video/7350123456789012345'),
    ).toBe('7350123456789012345');
    expect(
      extractTikTokIdFromUrl('https://www.tiktok.com/@creator/photo/7350987654321098765?lang=en'),
    ).toBe('7350987654321098765');
    expect(extractTikTokIdFromUrl('https://www.tiktok.com/@creator')).toBeNull();

    const photoImg = document.createElement('img');
    photoImg.src = 'https://p16-sign.tiktokcdn-us.com/obj/slide1.jpg';
    Object.defineProperty(photoImg, 'naturalWidth', { value: 1080 });
    Object.defineProperty(photoImg, 'naturalHeight', { value: 1440 });
    expect(isLikelyAvatarOrIcon(photoImg)).toBe(false);

    const avatarImg = document.createElement('img');
    avatarImg.src = 'https://p16-sign-sg.tiktokcdn.com/aweme/100x100/avatar.jpeg';
    Object.defineProperty(avatarImg, 'naturalWidth', { value: 100 });
    Object.defineProperty(avatarImg, 'naturalHeight', { value: 100 });
    expect(isLikelyAvatarOrIcon(avatarImg)).toBe(true);
  });

  it('attaches TikTok Quick Download and companion .mp3 Audio pill on video players', async () => {
    document.body.innerHTML = `
      <div data-e2e="feed-video" id="tt-feed-card">
        <a href="https://www.tiktok.com/@creator/video/7350123456789012345">watch</a>
        <div class="css-123-DivVideoWrapper" id="tt-video-wrap">
          <video poster="https://p16-sign.tiktokcdn.com/poster.jpg"></video>
        </div>
      </div>
    `;

    const videoItem = makeItem({
      id: '7350123456789012345',
      platform: 'tiktok',
      type: 'video',
      shortcode: '7350123456789012345',
      url: 'https://v16.tiktokcdn.com/tt_video_hd.mp4',
      hdUrl: 'https://v16.tiktokcdn.com/tt_video_hd.mp4',
    });
    const audioItem = makeItem({
      id: 'tt_audio_998877',
      platform: 'tiktok',
      type: 'audio',
      shortcode: '7350123456789012345',
      url: 'https://sf16-ies-music-va.tiktokcdn.com/companion_track.mp3',
      hdUrl: 'https://sf16-ies-music-va.tiktokcdn.com/companion_track.mp3',
      musicTitle: 'Chill Beat',
    });

    const sentItems: MediaItem[] = [];
    const ttCtx = makeContext({
      platform: 'tiktok',
      isFacebook: false,
      isTikTok: true,
      url: 'https://www.tiktok.com/@creator',
      pageKey: 'tt_creator',
      tabType: 'videos',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'en',
      getPageContext: () => ttCtx,
      lookupMediaItem: (q) =>
        q.shortcode === '7350123456789012345' && q.type !== 'audio'
          ? videoItem
          : null,
      lookupTikTokAudioItem: (sc) =>
        sc === '7350123456789012345' ? audioItem : null,
      sendDownloadSingle: async (item) => {
        sentItems.push(item);
        return { ok: true };
      },
    });

    manager.scanAndAttach();
    manager.scanAndAttach();

    const videoBtn = document.querySelector<HTMLButtonElement>(
      '#tt-video-wrap .fb-bd-inline-btn[data-variant="video"]',
    );
    const audioBtn = document.querySelector<HTMLButtonElement>(
      '#tt-video-wrap .fb-bd-inline-btn[data-variant="audio"]',
    );
    expect(videoBtn).not.toBeNull();
    expect(audioBtn).not.toBeNull();
    expect(audioBtn!.textContent).toContain('Audio');
    expect(
      document.querySelectorAll('#tt-feed-card .fb-bd-inline-btn'),
    ).toHaveLength(2);

    videoBtn!.click();
    audioBtn!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(sentItems).toHaveLength(2);
    expect(sentItems[0].id).toBe('7350123456789012345');
    expect(sentItems[1].id).toBe('tt_audio_998877');
    expect(sentItems[1].type).toBe('audio');

    manager.destroy();
  });

  it('attaches TikTok Photo Mode All-Slides and companion Audio pills and enqueues all slides', async () => {
    document.body.innerHTML = `
      <div data-e2e="browse-video" id="tt-photo-post">
        <a href="https://www.tiktok.com/@creator/photo/7350987654321098765">photo</a>
        <div data-e2e="detail-photo" id="tt-detail-photo">
          <img src="https://p16-sign.tiktokcdn-us.com/slide1.jpg" width="1080" height="1440" />
          <img src="https://p16-sign.tiktokcdn-us.com/slide2.jpg" width="1080" height="1440" />
          <img src="https://p16-sign.tiktokcdn-us.com/slide3.jpg" width="1080" height="1440" />
        </div>
      </div>
    `;

    for (const img of document.querySelectorAll<HTMLImageElement>('#tt-detail-photo img')) {
      Object.defineProperty(img, 'naturalWidth', { value: 1080 });
      Object.defineProperty(img, 'naturalHeight', { value: 1440 });
    }

    const photoSlides: MediaItem[] = [
      makeItem({
        id: '7350987654321098765_s1',
        platform: 'tiktok',
        type: 'photo',
        shortcode: '7350987654321098765',
        slideIndex: 1,
        url: 'https://p16-sign.tiktokcdn-us.com/slide1_hd.jpg',
      }),
      makeItem({
        id: '7350987654321098765_s2',
        platform: 'tiktok',
        type: 'photo',
        shortcode: '7350987654321098765',
        slideIndex: 2,
        url: 'https://p16-sign.tiktokcdn-us.com/slide2_hd.jpg',
      }),
      makeItem({
        id: '7350987654321098765_s3',
        platform: 'tiktok',
        type: 'photo',
        shortcode: '7350987654321098765',
        slideIndex: 3,
        url: 'https://p16-sign.tiktokcdn-us.com/slide3_hd.jpg',
      }),
    ];
    const audioItem = makeItem({
      id: 'tt_audio_554433',
      platform: 'tiktok',
      type: 'audio',
      shortcode: '7350987654321098765',
      url: 'https://muscdn.com/photo_bgm.mp3',
    });

    const enqueuedBatches: MediaItem[][] = [];
    const downloadedSingle: MediaItem[] = [];
    const ttCtx = makeContext({
      platform: 'tiktok',
      isFacebook: false,
      isTikTok: true,
      url: 'https://www.tiktok.com/@creator/photo/7350987654321098765',
      pageKey: 'tt_creator',
      tabType: 'posts',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'en',
      getPageContext: () => ttCtx,
      lookupMediaItem: () => null,
      lookupCarouselSlides: (sc) =>
        sc === '7350987654321098765' ? [...photoSlides, audioItem] : [],
      lookupTikTokAudioItem: (sc) =>
        sc === '7350987654321098765' ? audioItem : null,
      sendDownloadSingle: async (item) => {
        downloadedSingle.push(item);
        return { ok: true };
      },
      sendEnqueueDownloads: async (items) => {
        enqueuedBatches.push(items);
        return { ok: true };
      },
    });

    manager.scanAndAttach();

    const allBtn = document.querySelector<HTMLButtonElement>(
      '#tt-detail-photo [data-fb-bd-carousel-btn="1"]',
    );
    const audioBtn = document.querySelector<HTMLButtonElement>(
      '#tt-detail-photo [data-fb-bd-audio-btn="1"]',
    );
    const photoBtn = document.querySelector<HTMLButtonElement>(
      '#tt-detail-photo .fb-bd-inline-btn[data-variant="photo"]',
    );

    expect(allBtn).not.toBeNull();
    expect(allBtn!.textContent).toContain('All (3)');
    expect(audioBtn).not.toBeNull();
    expect(photoBtn).not.toBeNull();

    allBtn!.click();
    audioBtn!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(enqueuedBatches).toHaveLength(1);
    expect(enqueuedBatches[0].map((i) => i.id)).toEqual([
      '7350987654321098765_s1',
      '7350987654321098765_s2',
      '7350987654321098765_s3',
    ]);
    expect(downloadedSingle).toHaveLength(1);
    expect(downloadedSingle[0].id).toBe('tt_audio_554433');

    manager.destroy();
  });

  it('resolves TikTok video & companion audio on demand via resolveTikTokShortcodeAll', async () => {
    document.body.innerHTML = `
      <div data-e2e="browse-video" id="tt-ondemand-player">
        <a href="https://www.tiktok.com/@creator/video/7350777888999000111">video</a>
        <video></video>
      </div>
    `;

    const resolvedVideo = makeItem({
      id: '7350777888999000111',
      platform: 'tiktok',
      type: 'video',
      shortcode: '7350777888999000111',
      url: 'https://v16.tiktokcdn.com/ondemand.mp4',
      hdUrl: 'https://v16.tiktokcdn.com/ondemand.mp4',
    });
    const resolvedAudio = makeItem({
      id: 'tt_audio_ondemand',
      platform: 'tiktok',
      type: 'audio',
      shortcode: '7350777888999000111',
      url: 'https://sf16.tiktokcdn.com/ondemand.mp3',
    });

    const sentItems: MediaItem[] = [];
    const ttCtx = makeContext({
      platform: 'tiktok',
      isFacebook: false,
      isTikTok: true,
      url: 'https://www.tiktok.com/@creator/video/7350777888999000111',
      pageKey: 'tt_creator',
      tabType: 'videos',
    });

    const manager = new InlineButtonManager({
      getLanguage: () => 'vi',
      getPageContext: () => ttCtx,
      lookupMediaItem: () => null,
      lookupTikTokAudioItem: () => null,
      resolveTikTokShortcodeAll: async (sc) => {
        expect(sc).toBe('7350777888999000111');
        return [resolvedVideo, resolvedAudio];
      },
      sendDownloadSingle: async (item) => {
        sentItems.push(item);
        return { ok: true };
      },
    });

    manager.scanAndAttach();

    const videoBtn = document.querySelector<HTMLButtonElement>(
      '#tt-ondemand-player [data-variant="video"]',
    );
    expect(videoBtn).not.toBeNull();
    expect(
      document.querySelector('#tt-ondemand-player [data-fb-bd-audio-btn="1"]'),
    ).toBeNull();

    videoBtn!.click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(sentItems).toHaveLength(1);
    expect(sentItems[0].id).toBe('7350777888999000111');

    // Companion audio pill attaches right after on-demand resolution
    const audioBtn = document.querySelector<HTMLButtonElement>(
      '#tt-ondemand-player [data-fb-bd-audio-btn="1"]',
    );
    expect(audioBtn).not.toBeNull();
    expect(audioBtn!.textContent).toContain('Âm thanh');

    audioBtn!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(sentItems).toHaveLength(2);
    expect(sentItems[1].id).toBe('tt_audio_ondemand');

    manager.destroy();
  });
});

describe('ContentController GUARD_TRIGGERED & carousel lookup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('pauses active scan and forwards GUARD_TRIGGERED to background on bridge alert', () => {
    type RuntimeListener = (
      msg: RuntimeMessage,
      sender: chrome.runtime.MessageSender,
      sendResponse: (res: unknown) => void,
    ) => boolean;

    const listeners: RuntimeListener[] = [];
    const sentMessages: RuntimeMessage[] = [];

    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: vi.fn((msg: RuntimeMessage, cb?: (res: unknown) => void) => {
          sentMessages.push(msg);
          cb?.({ ok: true });
        }),
        onMessage: {
          addListener: vi.fn((fn: RuntimeListener) => {
            listeners.push(fn);
          }),
        },
      },
    });

    const controller = new ContentController();
    controller.init();

    // Start scan via runtime listener
    expect(listeners.length).toBeGreaterThan(0);
    listeners[0](
      {
        type: 'CMD_START_SCAN',
        filter: makeFilter(),
        settings: createDefaultSettings({ scrollDelayMs: 1000 }),
      },
      {} as chrome.runtime.MessageSender,
      () => {},
    );
    expect(controller.getScanStatus().state).toBe('scanning');

    // Simulate GUARD_TRIGGERED posted from MAIN-world interceptor
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          channel: WINDOW_BRIDGE_CHANNEL,
          type: 'GUARD_TRIGGERED',
          reason: 'rate_limit_429',
          platform: 'instagram',
          statusCode: 429,
          url: 'https://www.instagram.com/api/v1/feed/reels_media/',
        },
      }),
    );

    expect(controller.getScanStatus().state).toBe('paused');
    const guardMsg = sentMessages.find((m) => m.type === 'GUARD_TRIGGERED');
    expect(guardMsg).toEqual({
      type: 'GUARD_TRIGGERED',
      reason: 'rate_limit_429',
      platform: 'instagram',
      statusCode: 429,
      url: 'https://www.instagram.com/api/v1/feed/reels_media/',
      tabId: undefined,
    });

    // Also verify lookupCarouselSlides returns sorted slides
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          channel: WINDOW_BRIDGE_CHANNEL,
          type: 'MEDIA_CAPTURED',
          pageUrl: 'https://www.instagram.com/p/SORT999/',
          items: [
            makeItem({ id: 's2', shortcode: 'SORT999', slideIndex: 2 }),
            makeItem({ id: 's1', shortcode: 'SORT999', slideIndex: 1 }),
          ],
        },
      }),
    );

    expect(
      controller.lookupCarouselSlides('SORT999').map((i) => i.id),
    ).toEqual(['s1', 's2']);

    controller.destroy();
  });

  it('pauses autoScroll and fires GUARD_TRIGGERED (captcha) when TikTok CAPTCHA modal appears after scroll', () => {
    type RuntimeListener = (
      msg: RuntimeMessage,
      sender: chrome.runtime.MessageSender,
      sendResponse: (res: unknown) => void,
    ) => boolean;

    const listeners: RuntimeListener[] = [];
    const sentMessages: RuntimeMessage[] = [];
    const originalLocation = window.location;

    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL('https://www.tiktok.com/@creator'),
    });
    const scrollBySpy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});

    try {
      vi.stubGlobal('chrome', {
        runtime: {
          lastError: undefined,
          sendMessage: vi.fn((msg: RuntimeMessage, cb?: (res: unknown) => void) => {
            sentMessages.push(msg);
            cb?.({ ok: true });
          }),
          onMessage: {
            addListener: vi.fn((fn: RuntimeListener) => {
              listeners.push(fn);
            }),
          },
        },
      });

      document.body.innerHTML = `
        <div role="tablist">
          <div data-e2e="videos-tab" aria-selected="false">Videos</div>
          <div data-e2e="reposts-tab" aria-selected="true">Reposts</div>
        </div>
      `;

      const controller = new ContentController();
      controller.init();

      // Verify profile tab refinement detected 'reposts' even when URL stayed /@creator
      const ctxMessages = sentMessages.filter(
        (m): m is Extract<RuntimeMessage, { type: 'PAGE_CONTEXT_CHANGED' }> =>
          m.type === 'PAGE_CONTEXT_CHANGED',
      );
      expect(ctxMessages.at(-1)?.pageContext.platform).toBe('tiktok');
      expect(ctxMessages.at(-1)?.pageContext.tabType).toBe('reposts');

      // Start auto-scroll scan
      listeners[0](
        {
          type: 'CMD_START_SCAN',
          filter: makeFilter({ mediaTypes: ['photo', 'video', 'audio'] }),
          settings: createDefaultSettings({ scrollDelayMs: 1000 }),
        },
        {} as chrome.runtime.MessageSender,
        () => {},
      );
      expect(controller.getScanStatus().state).toBe('scanning');

      // Inject TikTok CAPTCHA modal before next scroll tick fires onAfterScroll
      const captcha = document.createElement('div');
      captcha.id = 'captcha-verify-container-main-page';
      document.body.appendChild(captcha);

      vi.advanceTimersByTime(1500);

      expect(controller.getScanStatus().state).toBe('paused');
      const guardMsg = sentMessages.find((m) => m.type === 'GUARD_TRIGGERED');
      expect(guardMsg).toEqual({
        type: 'GUARD_TRIGGERED',
        reason: 'captcha',
        platform: 'tiktok',
        statusCode: undefined,
        url: 'https://www.tiktok.com/@creator',
        tabId: undefined,
      });

      controller.destroy();
    } finally {
      scrollBySpy.mockRestore();
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });

  it('resolves TikTok post items & companion audio via resolveTikTokShortcodeAll and DOM fallback', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL('https://www.tiktok.com/@creator'),
    });

    const hydrationPayload = {
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              id: '7350555666777888999',
              desc: 'Hydrated TikTok Video',
              createTime: 1710000000,
              author: { uniqueId: 'creator' },
              video: {
                duration: 21,
                playAddr: 'https://v16.tiktokcdn.com/hydrated_h264.mp4',
                cover: 'https://p16-sign.tiktokcdn.com/hydrated_cover.jpg',
                bitrateInfo: [
                  {
                    CodecType: 'h264',
                    Bitrate: 1200000,
                    PlayAddr: {
                      Width: 1080,
                      Height: 1920,
                      UrlList: ['https://v16.tiktokcdn.com/hydrated_1080p.mp4'],
                    },
                  },
                ],
              },
              music: {
                id: '88776655',
                title: 'Hydrated Sound',
                authorName: 'DJ Test',
                playUrl: 'https://sf16-ies-music.tiktokcdn.com/hydrated_sound.mp3',
                duration: 21,
              },
            },
          },
        },
      },
    };

    const htmlDoc = `<!DOCTYPE html><html><head><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(hydrationPayload)}</script></head><body></body></html>`;

    try {
      vi.stubGlobal('chrome', {
        runtime: {
          lastError: undefined,
          sendMessage: vi.fn((_msg: RuntimeMessage, cb?: (res: unknown) => void) => {
            cb?.({ ok: true });
          }),
          onMessage: { addListener: vi.fn() },
        },
      });
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: true,
          text: async () => htmlDoc,
        })),
      );

      document.body.innerHTML = `
        <div data-e2e="feed-video">
          <a href="https://www.tiktok.com/@creator/video/7350111222333444555">v</a>
          <video src="https://v16.tiktokcdn.com/dom_fallback.mp4"></video>
        </div>
      `;

      const controller = new ContentController();
      controller.init();

      // DOM fallback captured the HTTP(S) <video>
      const domVideo = controller
        .lookupCarouselSlides('7350111222333444555')
        .find((i) => i.type === 'video');
      expect(domVideo).toBeDefined();
      expect(domVideo?.url).toBe('https://v16.tiktokcdn.com/dom_fallback.mp4');

      // On-demand resolution fetches __UNIVERSAL_DATA_FOR_REHYDRATION__ and ingests video + audio
      const resolved = await controller.resolveTikTokShortcodeAll(
        '7350555666777888999',
      );
      expect(resolved.some((i) => i.type === 'video' && i.id === '7350555666777888999')).toBe(true);
      const audio = controller.lookupTikTokAudioItem('7350555666777888999');
      expect(audio).not.toBeNull();
      expect(audio?.url).toBe('https://sf16-ies-music.tiktokcdn.com/hydrated_sound.mp3');

      controller.destroy();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });
});

describe('ContentController CMD_FETCH_MEDIA_RELAY', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('skips HTML 403 and <!doctype html> candidates and relays valid MP4 binary in 1.5 MiB chunks', async () => {
    type RuntimeListener = (
      msg: RuntimeMessage,
      sender: chrome.runtime.MessageSender,
      sendResponse: (res: unknown) => void,
    ) => boolean;

    const listeners: RuntimeListener[] = [];
    const sentMessages: RuntimeMessage[] = [];
    const totalBytes = 1572864 + 1024;
    const mp4Bytes = new Uint8Array(totalBytes);
    // Standard MP4 ftyp header followed by deterministic payload
    mp4Bytes.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);
    for (let i = 8; i < totalBytes; i++) {
      mp4Bytes[i] = (i * 31 + 7) & 0xff;
    }

    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: vi.fn((msg: RuntimeMessage, cb?: (res: unknown) => void) => {
          sentMessages.push(msg);
          if (msg.type === 'OFFSCREEN_RELAY_COMPLETE') {
            cb?.({
              ok: true,
              data: {
                objectUrl: 'blob:https://offscreen/relayed-mp4',
                blobSize: msg.totalBytes,
                mimeType: msg.mimeType,
              },
            });
            return;
          }
          cb?.({ ok: true });
        }),
        onMessage: {
          addListener: vi.fn((fn: RuntimeListener) => {
            listeners.push(fn);
          }),
        },
      },
    });

    const fetchCalls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        fetchCalls.push({ url, init });
        if (url.includes('forbidden-403')) {
          return {
            ok: false,
            status: 403,
            headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
            arrayBuffer: async () => new TextEncoder().encode('<html>403</html>').buffer,
          };
        }
        if (url.includes('spoofed-html')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/octet-stream' }),
            arrayBuffer: async () =>
              new TextEncoder().encode('<!DOCTYPE html><html>blocked</html>').buffer,
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'video/mp4' }),
          arrayBuffer: async () => mp4Bytes.buffer.slice(0),
        };
      }),
    );

    const controller = new ContentController();
    controller.init();
    expect(listeners.length).toBeGreaterThan(0);

    let asyncResponse: unknown;
    let resolveResponse!: () => void;
    const responseDone = new Promise<void>((resolve) => {
      resolveResponse = resolve;
    });

    const keepChannelOpen = listeners[0](
      {
        type: 'CMD_FETCH_MEDIA_RELAY',
        requestId: 'relay-1',
        url: 'https://v16-webapp-prime.tiktok.com/forbidden-403.mp4',
        fallbackUrls: [
          'https://v19-webapp-prime.tiktok.com/spoofed-html.mp4',
          'https://v77-webapp-prime.tiktok.com/valid-video.mp4',
        ],
        mediaId: '7350123456789012345',
        expectedType: 'video',
      },
      {} as chrome.runtime.MessageSender,
      (res) => {
        asyncResponse = res;
        resolveResponse();
      },
    );

    expect(keepChannelOpen).toBe(true);
    await responseDone;

    expect(fetchCalls).toHaveLength(3);
    expect(fetchCalls.map((c) => c.url)).toEqual([
      'https://v16-webapp-prime.tiktok.com/forbidden-403.mp4',
      'https://v19-webapp-prime.tiktok.com/spoofed-html.mp4',
      'https://v77-webapp-prime.tiktok.com/valid-video.mp4',
    ]);
    for (const call of fetchCalls) {
      expect(call.init?.credentials).toBe('include');
    }

    const chunkMsgs = sentMessages.filter(
      (m): m is Extract<RuntimeMessage, { type: 'OFFSCREEN_RELAY_CHUNK' }> =>
        m.type === 'OFFSCREEN_RELAY_CHUNK',
    );
    expect(chunkMsgs).toHaveLength(2);
    expect(chunkMsgs.every((m) => m.requestId === 'relay-1')).toBe(true);

    // Reassemble base64 chunks and verify exact byte-for-byte match
    const decodedChunks = chunkMsgs.map((m) => {
      const bin = atob(m.chunkBase64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        arr[i] = bin.charCodeAt(i);
      }
      return arr;
    });
    expect(decodedChunks[0].length).toBe(1572864);
    expect(decodedChunks[1].length).toBe(1024);

    const reassembled = new Uint8Array(totalBytes);
    reassembled.set(decodedChunks[0], 0);
    reassembled.set(decodedChunks[1], 1572864);
    expect(reassembled).toEqual(mp4Bytes);

    const completeMsg = sentMessages.find(
      (m): m is Extract<RuntimeMessage, { type: 'OFFSCREEN_RELAY_COMPLETE' }> =>
        m.type === 'OFFSCREEN_RELAY_COMPLETE',
    );
    expect(completeMsg).toEqual({
      type: 'OFFSCREEN_RELAY_COMPLETE',
      requestId: 'relay-1',
      mimeType: 'video/mp4',
      totalBytes,
    });

    expect(asyncResponse).toEqual({
      ok: true,
      data: {
        objectUrl: 'blob:https://offscreen/relayed-mp4',
        blobSize: totalBytes,
        mimeType: 'video/mp4',
      },
    });

    controller.destroy();
  });

  it('returns failure with statusCode when all relay candidates fail', async () => {
    type RuntimeListener = (
      msg: RuntimeMessage,
      sender: chrome.runtime.MessageSender,
      sendResponse: (res: unknown) => void,
    ) => boolean;

    const listeners: RuntimeListener[] = [];
    const sentMessages: RuntimeMessage[] = [];

    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: vi.fn((msg: RuntimeMessage, cb?: (res: unknown) => void) => {
          sentMessages.push(msg);
          cb?.({ ok: true });
        }),
        onMessage: {
          addListener: vi.fn((fn: RuntimeListener) => {
            listeners.push(fn);
          }),
        },
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('json-err')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            arrayBuffer: async () => new TextEncoder().encode('{"error":true}').buffer,
          };
        }
        return {
          ok: false,
          status: 403,
          headers: new Headers({ 'content-type': 'text/html' }),
          arrayBuffer: async () => new ArrayBuffer(0),
        };
      }),
    );

    const controller = new ContentController();
    controller.init();

    let asyncResponse: unknown;
    let resolveResponse!: () => void;
    const responseDone = new Promise<void>((resolve) => {
      resolveResponse = resolve;
    });

    listeners[0](
      {
        type: 'CMD_FETCH_MEDIA_RELAY',
        requestId: 'relay-fail',
        url: 'https://v16-webapp-prime.tiktok.com/json-err.mp4',
        fallbackUrls: ['https://v19-webapp-prime.tiktok.com/403.mp4'],
        mediaId: '7350000000000000000',
        expectedType: 'video',
      },
      {} as chrome.runtime.MessageSender,
      (res) => {
        asyncResponse = res;
        resolveResponse();
      },
    );

    await responseDone;

    expect(
      sentMessages.some(
        (m) =>
          m.type === 'OFFSCREEN_RELAY_CHUNK' ||
          m.type === 'OFFSCREEN_RELAY_COMPLETE',
      ),
    ).toBe(false);
    expect(asyncResponse).toEqual({
      ok: false,
      error: 'HTTP 403',
      data: { statusCode: 403 },
    });

    controller.destroy();
  });
});
