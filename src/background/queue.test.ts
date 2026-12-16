import { describe, expect, it, vi } from 'vitest';
import type { DownloadTask, ExtensionSettings, GuardAlert, MediaItem } from '@shared/types';
import { createDefaultSettings } from '@shared/utils';
import {
  DownloadQueueManager,
  extractFullResPhotoUrlFromHtml,
  GuardDetectedError,
  isScaledOrThumbnailPhotoUrl,
  type QueueAdapter,
  refreshExpiredMediaItem,
  resolveFullResPhotoUrl,
  shouldResolveFullResPhoto,
} from './queue';

function makePhotoItem(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: '1234567890',
    type: 'photo',
    pageKey: 'sample_page',
    pageName: 'Sample Page',
    url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/s320x320/photo_thumb.jpg',
    discoveredAt: 1_700_000_000_000,
    source: 'network',
    ...overrides,
  };
}

function makeVideoItem(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: '99887766',
    type: 'video',
    pageKey: 'sample_page',
    pageName: 'Sample Page',
    url: 'https://video.xx.fbcdn.net/sd.mp4',
    sdUrl: 'https://video.xx.fbcdn.net/sd.mp4',
    dashVideoUrl: 'https://video.xx.fbcdn.net/dash_video.mp4',
    dashAudioUrl: 'https://video.xx.fbcdn.net/dash_audio.mp4',
    needsMux: true,
    discoveredAt: 1_700_000_000_000,
    source: 'network',
    ...overrides,
  };
}

describe('Photo full-res resolver', () => {
  it('detects scaled and cropped Facebook thumbnail URLs', () => {
    expect(
      isScaledOrThumbnailPhotoUrl('https://scontent.xx.fbcdn.net/v/t39.30808-6/s320x320/abc.jpg'),
    ).toBe(true);
    expect(
      isScaledOrThumbnailPhotoUrl('https://scontent.xx.fbcdn.net/v/t39.30808-6/p206x206/abc.jpg'),
    ).toBe(true);
    expect(
      isScaledOrThumbnailPhotoUrl(
        'https://scontent.xx.fbcdn.net/v/t39.30808-6/123.jpg?stp=dst-jpg_p480x480_tt6',
      ),
    ).toBe(true);
    expect(
      isScaledOrThumbnailPhotoUrl(
        'https://scontent.xx.fbcdn.net/v/t39.30808-6/123.jpg?stp=dst-jpg_s720x720',
      ),
    ).toBe(true);
    expect(
      isScaledOrThumbnailPhotoUrl(
        'https://scontent.xx.fbcdn.net/v/t39.30808-6/123456789_n.jpg?_nc_cat=101',
      ),
    ).toBe(false);
  });

  it('determines when on-demand photo resolution is needed', () => {
    expect(shouldResolveFullResPhoto(makePhotoItem())).toBe(true);
    expect(
      shouldResolveFullResPhoto(
        makePhotoItem({
          url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/full_n.jpg',
          hdUrl: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/full_n.jpg',
        }),
      ),
    ).toBe(false);
    expect(shouldResolveFullResPhoto(makeVideoItem())).toBe(false);
    expect(
      shouldResolveFullResPhoto(
        makePhotoItem({
          platform: 'instagram',
          permalink: 'https://www.instagram.com/p/C8abc/',
        }),
      ),
    ).toBe(false);
    expect(
      shouldResolveFullResPhoto(
        makePhotoItem({
          platform: 'tiktok',
          permalink: 'https://www.tiktok.com/@creator/photo/7300000000000001',
        }),
      ),
    ).toBe(false);
    expect(
      shouldResolveFullResPhoto(
        makePhotoItem({
          platform: undefined,
          permalink: 'https://www.tiktok.com/@creator/photo/7300000000000002',
        }),
      ),
    ).toBe(false);
  });

  it('extracts highest-res viewer_image URI from HTML hydration JSON with XSSI prefix', () => {
    const html = `
      <!doctype html>
      <html>
        <body>
          <script type="application/json" data-sjs>
            for (;;);{"require":[["ScheduledServerJS","handle",null,[{"__bbox":{"result":{"data":{"currMedia":{"__typename":"Photo","id":"1234567890","photo_image":{"uri":"https:\\/\\/scontent.xx.fbcdn.net\\/v\\/p720x720\\/mid.jpg?a=1\\u0026b=2","width":720,"height":720},"viewer_image":{"uri":"https:\\/\\/scontent.xx.fbcdn.net\\/v\\/t39.30808-6\\/full_hd_n.jpg?oh=abc\\u0026oe=123","width":2048,"height":1365}}}}}}}]]]}
          </script>
        </body>
      </html>
    `;

    const extracted = extractFullResPhotoUrlFromHtml(html, '1234567890');
    expect(extracted).toBe(
      'https://scontent.xx.fbcdn.net/v/t39.30808-6/full_hd_n.jpg?oh=abc&oe=123',
    );
  });

  it('fetches photo permalink with credentials and falls back gracefully on failure', async () => {
    const item = makePhotoItem();
    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        `<script type="application/json">{"viewer_image":{"uri":"https:\\/\\/scontent.xx.fbcdn.net\\/full.jpg?a=1\\u0026b=2","width":1920,"height":1080}}</script>`,
        { status: 200 },
      ),
    );

    const resolved = await resolveFullResPhotoUrl(item, okFetch);
    expect(resolved).toBe('https://scontent.xx.fbcdn.net/full.jpg?a=1&b=2');
    expect(okFetch).toHaveBeenCalledWith(
      'https://www.facebook.com/photo/?fbid=1234567890',
      expect.objectContaining({ credentials: 'include' }),
    );

    const failFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('Network error'));
    const fallback = await resolveFullResPhotoUrl(item, failFetch);
    expect(fallback).toBe(item.url);
  });
});

function createHarness(
  settingsOverrides: Partial<ExtensionSettings> = {},
  adapterOverrides: Partial<QueueAdapter> = {},
) {
  let settings = createDefaultSettings({
    concurrency: 2,
    downloadDelayMs: 0,
    ...settingsOverrides,
  });
  const updates: Array<{ tasks: DownloadTask[]; paused: boolean }> = [];
  const completed: DownloadTask[] = [];

  const adapter: QueueAdapter = {
    getSettings: () => settings,
    getPageContext: () => ({ pageKey: 'sample_page', pageName: 'Sample Page' }),
    resolvePhotoUrl: async (item) => item.hdUrl || item.url,
    startDownload: async () => {},
    cancelChromeDownload: async () => {},
    muxDashStreams: async ({ requestId }) => ({
      type: 'OFFSCREEN_MUX_RESULT',
      requestId,
      success: true,
      objectUrl: 'blob:chrome-extension://test/123',
      blobSize: 1024,
      mimeType: 'video/mp4',
    }),
    revokeObjectUrl: async () => {},
    onQueueUpdated: (tasks, paused) => {
      updates.push({ tasks, paused });
    },
    onTaskCompleted: async (task) => {
      completed.push(task);
    },
    sleep: async () => {},
    ...adapterOverrides,
  };

  const manager = new DownloadQueueManager(adapter);
  return {
    manager,
    updates,
    completed,
    setSettings: (next: Partial<ExtensionSettings>) => {
      settings = createDefaultSettings({ ...settings, ...next });
    },
  };
}

async function flushQueueWork(ticks = 15): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe('DownloadQueueManager', () => {
  it('enforces concurrency limit and completes all queued items', async () => {
    let active = 0;
    let peakActive = 0;
    const resolvers: Array<() => void> = [];

    const { manager, completed } = createHarness(
      { concurrency: 2, downloadDelayMs: 0 },
      {
        startDownload: () =>
          new Promise<void>((resolve) => {
            active += 1;
            peakActive = Math.max(peakActive, active);
            resolvers.push(() => {
              active -= 1;
              resolve();
            });
          }),
      },
    );

    const items = [1, 2, 3, 4].map((n) =>
      makePhotoItem({
        id: `1000${n}`,
        url: `https://scontent.xx.fbcdn.net/full_${n}.jpg`,
        hdUrl: `https://scontent.xx.fbcdn.net/full_${n}.jpg`,
      }),
    );

    manager.enqueue(items);
    await flushQueueWork(4);

    expect(peakActive).toBe(2);
    expect(resolvers).toHaveLength(2);

    // Complete first two, next two should start
    resolvers.shift()?.();
    resolvers.shift()?.();
    await flushQueueWork(4);
    expect(resolvers).toHaveLength(2);

    resolvers.shift()?.();
    resolvers.shift()?.();
    await flushQueueWork(4);

    expect(completed).toHaveLength(4);
    expect(manager.getTasks().every((t) => t.status === 'completed')).toBe(true);
  });

  it('retries transient failures up to 2 times and supports retryFailed()', async () => {
    let calls = 0;
    const { manager, completed } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        startDownload: async () => {
          calls += 1;
          if (calls <= 2) {
            throw new Error('NETWORK_FAILED');
          }
        },
      },
    );

    manager.enqueue([
      makePhotoItem({
        id: 'retry1',
        url: 'https://scontent.xx.fbcdn.net/a.jpg',
        hdUrl: 'https://scontent.xx.fbcdn.net/a.jpg',
      }),
    ]);

    await flushQueueWork(6);
    expect(calls).toBe(3);
    expect(completed).toHaveLength(1);
    expect(manager.getTasks()[0].retryCount).toBe(2);
    expect(manager.getTasks()[0].status).toBe('completed');

    // Now test failing all 3 attempts then manually calling retryFailed()
    let alwaysFailCalls = 0;
    let shouldSucceed = false;
    const failHarness = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        startDownload: async () => {
          alwaysFailCalls += 1;
          if (!shouldSucceed) {
            throw new Error('HTTP_503');
          }
        },
      },
    );

    failHarness.manager.enqueue([
      makePhotoItem({
        id: 'retry2',
        url: 'https://scontent.xx.fbcdn.net/b.jpg',
        hdUrl: 'https://scontent.xx.fbcdn.net/b.jpg',
      }),
    ]);

    await flushQueueWork(6);
    expect(alwaysFailCalls).toBe(3);
    expect(failHarness.manager.getTasks()[0].status).toBe('failed');
    expect(failHarness.manager.getTasks()[0].error).toBe('HTTP_503');

    shouldSucceed = true;
    const retriedCount = failHarness.manager.retryFailed();
    expect(retriedCount).toBe(1);
    await flushQueueWork(6);
    expect(failHarness.manager.getTasks()[0].status).toBe('completed');
  });

  it('handles pause, resume, and cancel transitions cleanly', async () => {
    const firstDownloadGate: { release?: () => void } = {};
    const cancelledChromeIds: number[] = [];

    const { manager } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        startDownload: (_opts, _onProgress, onChromeDownloadId) =>
          new Promise<void>((resolve) => {
            onChromeDownloadId?.(42);
            firstDownloadGate.release = resolve;
          }),
        cancelChromeDownload: async (id) => {
          cancelledChromeIds.push(id);
        },
      },
    );

    const added = manager.enqueue([
      makePhotoItem({ id: 'p1', hdUrl: 'https://scontent.xx.fbcdn.net/1.jpg' }),
      makePhotoItem({ id: 'p2', hdUrl: 'https://scontent.xx.fbcdn.net/2.jpg' }),
    ]);

    await flushQueueWork(4);
    expect(manager.getTasks()[0].status).toBe('downloading');
    expect(manager.getTasks()[1].status).toBe('queued');

    manager.pause();
    expect(manager.isPaused()).toBe(true);

    // Cancel task 1 while downloading
    await manager.cancel(added[0].id);
    expect(cancelledChromeIds).toEqual([42]);
    expect(manager.getTasks()[0].status).toBe('cancelled');

    firstDownloadGate.release?.();
    await flushQueueWork(4);
    // Task 2 should still stay queued while paused
    expect(manager.getTasks()[1].status).toBe('queued');

    // Resume and allow task 2 to start
    manager.resume();
    await flushQueueWork(4);
    expect(manager.getTasks()[1].status).toBe('downloading');
  });

  it('muxes DASH video+audio and revokes objectUrl, or falls back to directUrl on mux failure', async () => {
    const downloadedUrls: string[] = [];
    const revokedUrls: string[] = [];

    const muxSuccessHarness = createHarness(
      { videoQualityMode: 'auto_hd_mux', concurrency: 1, downloadDelayMs: 0 },
      {
        startDownload: async (opts) => {
          downloadedUrls.push(opts.url);
        },
        revokeObjectUrl: async (url) => {
          revokedUrls.push(url);
        },
      },
    );

    muxSuccessHarness.manager.enqueue([makeVideoItem()]);
    await flushQueueWork(6);

    expect(downloadedUrls).toEqual(['blob:chrome-extension://test/123']);
    expect(revokedUrls).toEqual(['blob:chrome-extension://test/123']);
    expect(muxSuccessHarness.manager.getTasks()[0].status).toBe('completed');

    // Fallback when mux fails
    const fallbackUrls: string[] = [];
    const muxFailHarness = createHarness(
      { videoQualityMode: 'auto_hd_mux', concurrency: 1, downloadDelayMs: 0 },
      {
        muxDashStreams: async ({ requestId }) => ({
          type: 'OFFSCREEN_MUX_RESULT',
          requestId,
          success: false,
          error: 'Combined DASH stream size exceeds 400MB limit.',
        }),
        startDownload: async (opts) => {
          fallbackUrls.push(opts.url);
        },
      },
    );

    muxFailHarness.manager.enqueue([makeVideoItem()]);
    await flushQueueWork(6);

    expect(fallbackUrls).toEqual(['https://video.xx.fbcdn.net/sd.mp4']);
    expect(muxFailHarness.manager.getTasks()[0].status).toBe('completed');
  });

  it('refreshes expired CDN URL on 403 error before retrying and succeeds', async () => {
    const attemptedUrls: string[] = [];
    const refreshCalls: MediaItem[] = [];

    const { manager, completed } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        refreshMediaItem: async (item) => {
          refreshCalls.push(item);
          return {
            ...item,
            url: 'https://scontent.xx.fbcdn.net/fresh_token.jpg',
            hdUrl: 'https://scontent.xx.fbcdn.net/fresh_token.jpg',
          };
        },
        startDownload: async (opts) => {
          attemptedUrls.push(opts.url);
          if (opts.url.includes('expired_token')) {
            throw new Error('SERVER_FORBIDDEN (HTTP 403)');
          }
        },
      },
    );

    manager.enqueue([
      makePhotoItem({
        id: '101010',
        url: 'https://scontent.xx.fbcdn.net/expired_token.jpg',
        hdUrl: 'https://scontent.xx.fbcdn.net/expired_token.jpg',
      }),
    ]);

    await flushQueueWork(6);
    expect(refreshCalls).toHaveLength(1);
    expect(attemptedUrls).toEqual([
      'https://scontent.xx.fbcdn.net/expired_token.jpg',
      'https://scontent.xx.fbcdn.net/fresh_token.jpg',
    ]);
    expect(completed).toHaveLength(1);
    expect(manager.getTasks()[0].status).toBe('completed');
  });

  it('hydrates interrupted downloading/muxing tasks back to queued and serializes non-completed tasks', async () => {
    const startedIds: string[] = [];
    const { manager } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        startDownload: async (opts) => {
          startedIds.push(opts.filename);
        },
      },
    );

    const baseItem = makePhotoItem({
      id: 'hyd_1',
      url: 'https://scontent.xx.fbcdn.net/full_1.jpg',
      hdUrl: 'https://scontent.xx.fbcdn.net/full_1.jpg',
    });

    const persistedTasks: DownloadTask[] = [
      {
        id: 'dl_1000_1',
        mediaId: 'hyd_1',
        pageKey: 'sample_page',
        mediaType: 'photo',
        item: baseItem,
        filename: 'sample_page/photos/hyd_1.jpg',
        status: 'downloading',
        progress: 45,
        chromeDownloadId: 77,
        retryCount: 0,
        addedAt: 1000,
      },
      {
        id: 'dl_1000_2',
        mediaId: 'hyd_2',
        pageKey: 'sample_page',
        mediaType: 'video',
        item: makeVideoItem({
          id: 'hyd_2',
          hdUrl: 'https://video.xx.fbcdn.net/hyd_2_hd.mp4',
          needsMux: false,
        }),
        filename: 'sample_page/videos/hyd_2.mp4',
        status: 'muxing',
        progress: 60,
        retryCount: 0,
        addedAt: 1001,
      },
      {
        id: 'dl_1000_3',
        mediaId: 'hyd_3',
        pageKey: 'sample_page',
        mediaType: 'photo',
        item: makePhotoItem({ id: 'hyd_3', hdUrl: 'https://scontent.xx.fbcdn.net/3.jpg' }),
        filename: 'sample_page/photos/hyd_3.jpg',
        status: 'failed',
        progress: 0,
        error: 'HTTP_503',
        retryCount: 2,
        addedAt: 1002,
      },
      {
        id: 'dl_1000_4',
        mediaId: 'hyd_4',
        pageKey: 'sample_page',
        mediaType: 'photo',
        item: makePhotoItem({ id: 'hyd_4', hdUrl: 'https://scontent.xx.fbcdn.net/4.jpg' }),
        filename: 'sample_page/photos/hyd_4.jpg',
        status: 'completed',
        progress: 100,
        retryCount: 0,
        addedAt: 1003,
        completedAt: 2000,
      },
    ];

    // Hydrate while paused to verify interrupted tasks are normalized to queued before running
    manager.hydrateTasks(persistedTasks, true);
    expect(manager.isPaused()).toBe(true);

    const snapshot = manager.getSerializableSnapshot();
    expect(snapshot.queuePaused).toBe(true);
    expect(snapshot.tasks).toHaveLength(3);
    expect(snapshot.tasks[0]).toMatchObject({
      id: 'dl_1000_1',
      status: 'queued',
      progress: 0,
      chromeDownloadId: undefined,
    });
    expect(snapshot.tasks[1]).toMatchObject({
      id: 'dl_1000_2',
      status: 'queued',
      progress: 0,
    });
    expect(snapshot.tasks[2]).toMatchObject({
      id: 'dl_1000_3',
      status: 'failed',
    });

    // Resuming runs the restored queued tasks
    manager.resume();
    await flushQueueWork(6);
    expect(startedIds).toEqual([
      'sample_page/photos/hyd_1.jpg',
      'sample_page/videos/hyd_2.mp4',
    ]);
  });

  it('triggers onGuardTriggered and pauses queue on HTTP 429', async () => {
    const alerts: GuardAlert[] = [];
    let attempts = 0;

    const { manager } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        onGuardTriggered: (alert) => {
          alerts.push(alert);
        },
        startDownload: async () => {
          attempts += 1;
          throw new Error('HTTP_429 TOO_MANY_REQUESTS');
        },
      },
    );

    manager.enqueue([
      makePhotoItem({
        id: 'guard_1',
        url: 'https://scontent.xx.fbcdn.net/guard_1.jpg',
        hdUrl: 'https://scontent.xx.fbcdn.net/guard_1.jpg',
      }),
      makePhotoItem({
        id: 'guard_2',
        url: 'https://scontent.xx.fbcdn.net/guard_2.jpg',
        hdUrl: 'https://scontent.xx.fbcdn.net/guard_2.jpg',
      }),
    ]);

    await flushQueueWork(6);

    expect(attempts).toBe(1);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].reason).toBe('rate_limit_429');
    expect(alerts[0].statusCode).toBe(429);
    expect(manager.isPaused()).toBe(true);
    expect(manager.getTasks()[0].status).toBe('queued');
    expect(manager.getTasks()[1].status).toBe('queued');
  });
});

describe('Expired media item refresher', () => {
  it('forces Facebook photo refresh even when URL does not match thumbnail pattern', async () => {
    const fullItem = makePhotoItem({
      id: '555666',
      url: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/full_expired_n.jpg',
      hdUrl: 'https://scontent.xx.fbcdn.net/v/t39.30808-6/full_expired_n.jpg',
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        `<script type="application/json">{"viewer_image":{"uri":"https:\\/\\/scontent.xx.fbcdn.net\\/v\\/t39.30808-6\\/full_fresh_n.jpg?oe=999","width":2048,"height":1536}}</script>`,
        { status: 200 },
      ),
    );

    // Without forceRefresh, shouldResolveFullResPhoto is false so URL stays unchanged
    const skipped = await resolveFullResPhotoUrl(fullItem, fetchMock, 12_000, false);
    expect(skipped).toBe(fullItem.hdUrl);
    expect(fetchMock).not.toHaveBeenCalled();

    // refreshExpiredMediaItem passes forceRefresh = true
    const refreshed = await refreshExpiredMediaItem(fullItem, fetchMock);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(refreshed?.url).toBe('https://scontent.xx.fbcdn.net/v/t39.30808-6/full_fresh_n.jpg?oe=999');
    expect(refreshed?.hdUrl).toBe('https://scontent.xx.fbcdn.net/v/t39.30808-6/full_fresh_n.jpg?oe=999');
  });

  it('refreshes Facebook video and Instagram media from permalink hydration JSON and throws GuardDetectedError on 429', async () => {
    const fbVideo = makeVideoItem({
      id: '777888999',
      platform: 'facebook',
      permalink: 'https://www.facebook.com/nasa/videos/777888999/',
      url: 'https://video.xx.fbcdn.net/old_sd.mp4',
      sdUrl: 'https://video.xx.fbcdn.net/old_sd.mp4',
      dashVideoUrl: undefined,
      dashAudioUrl: undefined,
      needsMux: false,
    });

    const fbFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        `<script type="application/json" data-sjs>for (;;);{"video":{"__typename":"Video","id":"777888999","browser_native_hd_url":"https:\\/\\/video.xx.fbcdn.net\\/fresh_hd.mp4?oe=abc","browser_native_sd_url":"https:\\/\\/video.xx.fbcdn.net\\/fresh_sd.mp4?oe=abc"}}</script>`,
        { status: 200 },
      ),
    );

    const refreshedFb = await refreshExpiredMediaItem(fbVideo, fbFetch);
    expect(fbFetch).toHaveBeenCalledWith(
      fbVideo.permalink,
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(refreshedFb?.hdUrl).toBe('https://video.xx.fbcdn.net/fresh_hd.mp4?oe=abc');
    expect(refreshedFb?.sdUrl).toBe('https://video.xx.fbcdn.net/fresh_sd.mp4?oe=abc');

    const igReel: MediaItem = {
      id: '3344556677',
      platform: 'instagram',
      type: 'reel',
      pageKey: 'ig_natgeo',
      shortcode: 'C8FreshCode',
      url: 'https://cdninstagram.com/old_reel.mp4',
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    const igFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        `<script type="application/json">{"media":{"pk":"3344556677","code":"C8FreshCode","product_type":"clips","video_versions":[{"url":"https:\\/\\/cdninstagram.com\\/fresh_reel_hd.mp4","width":1080,"height":1920}]}}</script>`,
        { status: 200 },
      ),
    );

    const refreshedIg = await refreshExpiredMediaItem(igReel, igFetch);
    expect(igFetch).toHaveBeenCalledWith(
      'https://www.instagram.com/reel/C8FreshCode/',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(refreshedIg?.hdUrl).toBe('https://cdninstagram.com/fresh_reel_hd.mp4');

    const rateLimitedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Too many requests', { status: 429 }));

    await expect(refreshExpiredMediaItem(igReel, rateLimitedFetch)).rejects.toBeInstanceOf(
      GuardDetectedError,
    );
  });

  it('respects tiktokCodecPreference (h264_first vs highest_bitrate) and downloads TikTok audio as .mp3', async () => {
    const h264Urls: string[] = [];
    const h264Harness = createHarness(
      {
        concurrency: 1,
        downloadDelayMs: 0,
        tiktokCodecPreference: 'h264_first',
      },
      {
        getPageContext: () => ({
          platform: 'tiktok',
          pageKey: 'tt_creator',
          pageName: '@creator',
        }),
        startDownload: async (opts) => {
          h264Urls.push(opts.url);
        },
      },
    );

    const ttVideo: MediaItem = {
      id: '735000111222333',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_creator',
      pageName: '@creator',
      url: 'https://v16-webapp-prime.tiktokcdn.com/video/h264_1080.mp4',
      hdUrl: 'https://v16-webapp-prime.tiktokcdn.com/video/h264_1080.mp4',
      sdUrl: 'https://v16-webapp-prime.tiktokcdn.com/video/h264_540.mp4',
      hevcUrl: 'https://v16-webapp-prime.tiktokcdn.com/video/bytevc1_1080.mp4',
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    h264Harness.manager.enqueue([ttVideo]);
    await flushQueueWork(6);
    expect(h264Urls).toEqual(['https://v16-webapp-prime.tiktokcdn.com/video/h264_1080.mp4']);

    const hevcUrls: string[] = [];
    const hevcHarness = createHarness(
      {
        concurrency: 1,
        downloadDelayMs: 0,
        tiktokCodecPreference: 'highest_bitrate',
      },
      {
        getPageContext: () => ({
          platform: 'tiktok',
          pageKey: 'tt_creator',
          pageName: '@creator',
        }),
        startDownload: async (opts) => {
          hevcUrls.push(opts.url);
        },
      },
    );

    hevcHarness.manager.enqueue([ttVideo]);
    await flushQueueWork(6);
    expect(hevcUrls).toEqual(['https://v16-webapp-prime.tiktokcdn.com/video/bytevc1_1080.mp4']);

    // TikTok companion audio item -> .mp3 filename & direct download
    const audioDownloads: Array<{ url: string; filename: string }> = [];
    const audioHarness = createHarness(
      {
        concurrency: 1,
        downloadDelayMs: 0,
      },
      {
        getPageContext: () => ({
          platform: 'tiktok',
          pageKey: 'tt_creator',
          pageName: '@creator',
        }),
        startDownload: async (opts) => {
          audioDownloads.push({ url: opts.url, filename: opts.filename });
        },
      },
    );

    const ttAudio: MediaItem = {
      id: 'tt_audio_987654',
      platform: 'tiktok',
      type: 'audio',
      pageKey: 'tt_creator',
      pageName: '@creator',
      url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/tos-maliva-ve-2774/track.mp3',
      hdUrl: 'https://sf16-ies-music-va.tiktokcdn.com/obj/tos-maliva-ve-2774/track.mp3',
      shortcode: '735000111222333',
      musicTitle: 'Original Sound',
      musicAuthor: 'creator',
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    const [audioTask] = audioHarness.manager.enqueue([ttAudio]);
    expect(audioTask.filename).toMatch(/^tt_creator\/audio\/\d{4}-\d{2}-\d{2}_tt_audio_987654\.mp3$/);
    await flushQueueWork(6);
    expect(audioDownloads).toEqual([
      {
        url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/tos-maliva-ve-2774/track.mp3',
        filename: audioTask.filename,
      },
    ]);
    expect(audioHarness.manager.getTasks()[0].status).toBe('completed');
  });

  it('refreshes expired TikTok video URL from __UNIVERSAL_DATA_FOR_REHYDRATION__ HTML and detects CAPTCHA guard', async () => {
    const expiredTikTokVideo: MediaItem = {
      id: '7388899900011122',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_creator',
      pageName: '@creator',
      shortcode: '7388899900011122',
      permalink: 'https://www.tiktok.com/@creator/video/7388899900011122',
      url: 'https://v16-webapp-prime.tiktokcdn.com/expired_h264.mp4',
      hdUrl: 'https://v16-webapp-prime.tiktokcdn.com/expired_h264.mp4',
      hevcUrl: 'https://v16-webapp-prime.tiktokcdn.com/expired_hevc.mp4',
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    const rehydrationPayload = {
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              id: '7388899900011122',
              desc: 'Fresh TikTok clip',
              createTime: 1_710_000_000,
              author: {
                uniqueId: 'creator',
                nickname: 'Creator',
              },
              video: {
                duration: 15,
                width: 1080,
                height: 1920,
                cover: 'https://p16-sign.tiktokcdn-us.com/fresh_cover.jpg',
                bitrateInfo: [
                  {
                    Bitrate: 1_500_000,
                    CodecType: 'h264',
                    GearName: 'normal_1080_0',
                    PlayAddr: {
                      Width: 1080,
                      Height: 1920,
                      UrlList: ['https://v16-webapp-prime.tiktokcdn.com/fresh_h264_1080.mp4'],
                    },
                  },
                  {
                    Bitrate: 2_400_000,
                    CodecType: 'bytevc1',
                    GearName: 'adapt_bytevc1_1080_1',
                    PlayAddr: {
                      Width: 1080,
                      Height: 1920,
                      UrlList: ['https://v16-webapp-prime.tiktokcdn.com/fresh_hevc_1080.mp4'],
                    },
                  },
                ],
              },
              music: {
                id: '555444333',
                title: 'Fresh Beat',
                authorName: 'DJ Fresh',
                duration: 15,
                playUrl: 'https://sf16-ies-music-va.tiktokcdn.com/fresh_audio.mp3',
              },
            },
          },
        },
      },
    };

    const ttFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        `<!doctype html><html><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(
          rehydrationPayload,
        )}</script></body></html>`,
        { status: 200 },
      ),
    );

    const refreshed = await refreshExpiredMediaItem(expiredTikTokVideo, ttFetch);
    expect(ttFetch).toHaveBeenCalledWith(
      'https://www.tiktok.com/@creator/video/7388899900011122',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(refreshed?.hdUrl).toBe('https://v16-webapp-prime.tiktokcdn.com/fresh_h264_1080.mp4');
    expect(refreshed?.hevcUrl).toBe('https://v16-webapp-prime.tiktokcdn.com/fresh_hevc_1080.mp4');

    const captchaFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        '<html><body><div id="captcha-verify-container-main-page"></div></body></html>',
        { status: 200 },
      ),
    );

    await expect(refreshExpiredMediaItem(expiredTikTokVideo, captchaFetch)).rejects.toMatchObject({
      name: 'GuardDetectedError',
      alert: {
        reason: 'captcha',
        platform: 'tiktok',
      },
    });
  });
});

describe('TikTok authenticated blob queue integration', () => {
  it('uses fetchAuthenticatedBlob, downloads returned objectUrl, updates progress, and always revokes objectUrl', async () => {
    const fetchRequests: Array<{ url: string; fallbackUrls?: string[] }> = [];
    const downloadedUrls: string[] = [];
    const revokedUrls: string[] = [];
    const observedProgress: number[] = [];

    const ttVideo: MediaItem = {
      id: '739000111222333',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_creator',
      pageName: '@creator',
      url: 'https://v16-webapp-prime.tiktok.com/video/primary.mp4',
      hdUrl: 'https://v16-webapp-prime.tiktok.com/video/primary.mp4',
      fallbackUrls: [
        'https://v19-webapp-prime.tiktok.com/video/mirror1.mp4',
        'https://v16m-webapp.tiktokcdn-us.com/video/mirror2.mp4',
      ],
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    const { manager, completed, updates } = createHarness(
      { concurrency: 1, downloadDelayMs: 0, tiktokCodecPreference: 'h264_first' },
      {
        getPageContext: () => ({
          platform: 'tiktok',
          pageKey: 'tt_creator',
          pageName: '@creator',
        }),
        fetchAuthenticatedBlob: async ({ url, fallbackUrls, onProgress }) => {
          fetchRequests.push({ url, fallbackUrls });
          onProgress(45, 450_000, 1_000_000);
          observedProgress.push(manager.getTasks()[0].progress);
          return {
            success: true,
            objectUrl: 'blob:chrome-extension://test/tiktok-blob-1',
          };
        },
        startDownload: async (opts) => {
          downloadedUrls.push(opts.url);
        },
        revokeObjectUrl: async (objectUrl) => {
          revokedUrls.push(objectUrl);
        },
      },
    );

    manager.enqueue([ttVideo]);
    await flushQueueWork(6);

    expect(fetchRequests).toEqual([
      {
        url: 'https://v16-webapp-prime.tiktok.com/video/primary.mp4',
        fallbackUrls: [
          'https://v19-webapp-prime.tiktok.com/video/mirror1.mp4',
          'https://v16m-webapp.tiktokcdn-us.com/video/mirror2.mp4',
        ],
      },
    ]);
    expect(observedProgress).toEqual([45]);
    expect(downloadedUrls).toEqual(['blob:chrome-extension://test/tiktok-blob-1']);
    expect(revokedUrls).toEqual(['blob:chrome-extension://test/tiktok-blob-1']);
    expect(completed).toHaveLength(1);
    expect(manager.getTasks()[0].status).toBe('completed');
    expect(updates.length).toBeGreaterThan(0);

    // Also verify objectUrl is revoked in finally even if startDownload throws
    const failedRevoked: string[] = [];
    const failDownloadHarness = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        fetchAuthenticatedBlob: async () => ({
          success: true,
          objectUrl: 'blob:chrome-extension://test/tiktok-blob-fail',
        }),
        startDownload: async () => {
          throw new Error('DISK_FULL');
        },
        revokeObjectUrl: async (objectUrl) => {
          failedRevoked.push(objectUrl);
        },
      },
    );

    failDownloadHarness.manager.enqueue([{ ...ttVideo, id: '739000111222334' }]);
    await flushQueueWork(8);
    expect(failedRevoked).toEqual([
      'blob:chrome-extension://test/tiktok-blob-fail',
      'blob:chrome-extension://test/tiktok-blob-fail',
      'blob:chrome-extension://test/tiktok-blob-fail',
    ]);
    expect(failDownloadHarness.manager.getTasks()[0].status).toBe('failed');
  });

  it('refreshes media item and retries when fetchAuthenticatedBlob returns 403 or HTML_RESPONSE, and pauses on 429', async () => {
    const fetchAttempts: Array<{ url: string; fallbackUrls?: string[] }> = [];
    const refreshCalls: MediaItem[] = [];
    const downloadedUrls: string[] = [];
    const revokedUrls: string[] = [];

    const ttVideo: MediaItem = {
      id: '739999000111222',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_creator',
      pageName: '@creator',
      permalink: 'https://www.tiktok.com/@creator/video/739999000111222',
      url: 'https://v16-webapp-prime.tiktok.com/expired.mp4',
      hdUrl: 'https://v16-webapp-prime.tiktok.com/expired.mp4',
      fallbackUrls: ['https://v19-webapp-prime.tiktok.com/expired_mirror.mp4'],
      discoveredAt: 1_700_000_000_000,
      source: 'network',
    };

    const { manager, completed } = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        getPageContext: () => ({
          platform: 'tiktok',
          pageKey: 'tt_creator',
          pageName: '@creator',
        }),
        refreshMediaItem: async (item) => {
          refreshCalls.push(item);
          return {
            ...item,
            url: 'https://v16-webapp-prime.tiktok.com/fresh.mp4',
            hdUrl: 'https://v16-webapp-prime.tiktok.com/fresh.mp4',
            fallbackUrls: ['https://v19-webapp-prime.tiktok.com/fresh_mirror.mp4'],
          };
        },
        fetchAuthenticatedBlob: async ({ url, fallbackUrls }) => {
          fetchAttempts.push({ url, fallbackUrls });
          if (url.includes('expired')) {
            return {
              success: false,
              statusCode: 403,
              error: 'HTML_RESPONSE',
            };
          }
          return {
            success: true,
            objectUrl: 'blob:chrome-extension://test/tiktok-fresh-blob',
          };
        },
        startDownload: async (opts) => {
          downloadedUrls.push(opts.url);
        },
        revokeObjectUrl: async (objectUrl) => {
          revokedUrls.push(objectUrl);
        },
      },
    );

    manager.enqueue([ttVideo]);
    await flushQueueWork(8);

    expect(refreshCalls).toHaveLength(1);
    expect(fetchAttempts).toEqual([
      {
        url: 'https://v16-webapp-prime.tiktok.com/expired.mp4',
        fallbackUrls: ['https://v19-webapp-prime.tiktok.com/expired_mirror.mp4'],
      },
      {
        url: 'https://v16-webapp-prime.tiktok.com/fresh.mp4',
        fallbackUrls: ['https://v19-webapp-prime.tiktok.com/fresh_mirror.mp4'],
      },
    ]);
    expect(downloadedUrls).toEqual(['blob:chrome-extension://test/tiktok-fresh-blob']);
    expect(revokedUrls).toEqual(['blob:chrome-extension://test/tiktok-fresh-blob']);
    expect(completed).toHaveLength(1);
    expect(manager.getTasks()[0].status).toBe('completed');
    expect(manager.getTasks()[0].retryCount).toBe(1);

    // Also verify 429 from fetchAuthenticatedBlob triggers Guard and pauses queue
    const guardAlerts: GuardAlert[] = [];
    const guardHarness = createHarness(
      { concurrency: 1, downloadDelayMs: 0 },
      {
        onGuardTriggered: (alert) => {
          guardAlerts.push(alert);
        },
        fetchAuthenticatedBlob: async () => ({
          success: false,
          statusCode: 429,
          error: 'TOO_MANY_REQUESTS',
        }),
      },
    );

    guardHarness.manager.enqueue([{ ...ttVideo, id: '739999000111223' }]);
    await flushQueueWork(6);
    expect(guardAlerts).toHaveLength(1);
    expect(guardAlerts[0].reason).toBe('rate_limit_429');
    expect(guardAlerts[0].statusCode).toBe(429);
    expect(guardHarness.manager.isPaused()).toBe(true);
    expect(guardHarness.manager.getTasks()[0].status).toBe('queued');
  });
});
