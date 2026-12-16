import { describe, expect, it, vi } from 'vitest';
import type { DownloadTask, ExtensionSettings, MediaItem } from '@shared/types';
import { createDefaultSettings } from '@shared/utils';
import {
  DownloadQueueManager,
  extractFullResPhotoUrlFromHtml,
  isScaledOrThumbnailPhotoUrl,
  type QueueAdapter,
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
});
