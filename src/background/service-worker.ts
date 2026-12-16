import { historyDb } from '@shared/db';
import type {
  BatchJobState,
  BatchUrlEntry,
  DownloadTask,
  ExtensionSettings,
  ExtensionStateSnapshot,
  GuardAlert,
  MediaItem,
  MediaType,
  PageContext,
  RuntimeMessage,
  RuntimeResponse,
  ScanFilter,
  ScanStatus,
} from '@shared/types';
import {
  createDefaultSettings,
  detectPageContext,
  isSupportedPageContext,
  mergeMediaItems,
  parseBatchUrlsInput,
} from '@shared/utils';
import {
  type AuthenticatedBlobFetchParams,
  type AuthenticatedBlobFetchResult,
  DownloadQueueManager,
  type MuxRequestParams,
  type MuxResponse,
  refreshExpiredMediaItem,
  resolveFullResPhotoUrl,
} from './queue';

const SETTINGS_STORAGE_KEY = 'fb_bd_settings';
const QUEUE_SNAPSHOT_STORAGE_KEY = 'fb_bd_queue_snapshot';
const QUEUE_PERSIST_DEBOUNCE_MS = 250;
const BATCH_TAB_LOAD_TIMEOUT_MS = 25_000;
const BATCH_HYDRATION_WAIT_MS = 1_500;
const BATCH_SCAN_TIMEOUT_MS = 90_000;
const OFFSCREEN_DOCUMENT_PATH = 'offscreen/offscreen.html';

interface TabState {
  pageContext: PageContext | null;
  items: MediaItem[];
  scanStatus: ScanStatus;
}

interface PendingDownloadWaiter {
  resolve: () => void;
  reject: (err: Error) => void;
  onProgress?: (bytesLoaded: number, bytesTotal?: number) => void;
  pollTimer?: ReturnType<typeof setInterval>;
}

const tabStates = new Map<number, TabState>();
const pageContextByPageKey = new Map<string, PageContext>();
const pendingDownloads = new Map<number, PendingDownloadWaiter>();
const muxProgressListeners = new Map<string, (progress: number) => void>();
const pendingMuxWaiters = new Map<string, (result: MuxResponse) => void>();
type FetchProgressListener = (progress: number, bytesLoaded: number, bytesTotal?: number) => void;
type OffscreenFetchResult = Extract<RuntimeMessage, { type: 'OFFSCREEN_FETCH_RESULT' }>;
const fetchProgressListeners = new Map<string, FetchProgressListener>();
const pendingFetchWaiters = new Map<string, (result: OffscreenFetchResult) => void>();

let currentSettings: ExtensionSettings = createDefaultSettings();
let settingsLoadedPromise: Promise<void> | null = null;
let queueHydratedPromise: Promise<void> | null = null;
let persistQueueTimer: ReturnType<typeof setTimeout> | null = null;
let creatingOffscreenPromise: Promise<void> | null = null;

let guardAlert: GuardAlert | null = null;

function createEmptyBatchJobState(): BatchJobState {
  return {
    status: 'idle',
    entries: [],
    currentIndex: -1,
    autoDownload: true,
    updatedAt: Date.now(),
  };
}

let batchJob: BatchJobState = createEmptyBatchJobState();
let batchRunToken = 0;
let batchActiveTabId: number | undefined;
let batchResumeWaiters: Array<() => void> = [];
const batchScanWaiters = new Map<number, () => void>();

function cloneBatchJobState(): BatchJobState {
  return {
    ...batchJob,
    filter: batchJob.filter
      ? { ...batchJob.filter, mediaTypes: [...batchJob.filter.mediaTypes] }
      : undefined,
    entries: batchJob.entries.map((entry) => ({ ...entry })),
  };
}

function emitBatchJobUpdated(): void {
  batchJob.updatedAt = Date.now();
  broadcastMessage({
    type: 'BATCH_JOB_UPDATED',
    batchJob: cloneBatchJobState(),
  });
}

function resolveBatchResumeWaiters(): void {
  const waiters = batchResumeWaiters;
  batchResumeWaiters = [];
  for (const resolve of waiters) {
    resolve();
  }
}

function notifyBatchScanWaiter(tabId?: number): void {
  if (typeof tabId !== 'number') return;
  const waiter = batchScanWaiters.get(tabId);
  if (waiter) {
    batchScanWaiters.delete(tabId);
    waiter();
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createIdleScanStatus(tabId?: number, pageKey?: string): ScanStatus {
  return {
    state: 'idle',
    tabId,
    pageKey,
    discoveredCount: 0,
    newCount: 0,
    scrollCount: 0,
    stagnantScrolls: 0,
    updatedAt: Date.now(),
  };
}

function getOrCreateTabState(tabId: number): TabState {
  let state = tabStates.get(tabId);
  if (!state) {
    state = {
      pageContext: null,
      items: [],
      scanStatus: createIdleScanStatus(tabId),
    };
    tabStates.set(tabId, state);
  }
  return state;
}

async function ensureSettingsLoaded(): Promise<ExtensionSettings> {
  if (!settingsLoadedPromise) {
    settingsLoadedPromise = (async () => {
      try {
        const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
        const raw = stored?.[SETTINGS_STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
        if (raw && typeof raw === 'object') {
          currentSettings = createDefaultSettings(raw);
        }
      } catch {
        currentSettings = createDefaultSettings();
      }
    })();
  }
  await settingsLoadedPromise;
  return currentSettings;
}

function broadcastMessage(message: RuntimeMessage): void {
  try {
    void chrome.runtime.sendMessage(message).catch(() => {});
  } catch {
    // Ignore when no UI listeners are open
  }
}

async function ensureOffscreenDocument(): Promise<void> {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);

  if (typeof chrome.runtime.getContexts === 'function') {
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType],
      documentUrls: [offscreenUrl],
    });
    if (existingContexts.length > 0) {
      return;
    }
  }

  if (creatingOffscreenPromise) {
    return creatingOffscreenPromise;
  }

  creatingOffscreenPromise = (async () => {
    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: ['BLOBS' as chrome.offscreen.Reason],
        justification: 'Fetch authenticated media blobs and mux separate DASH video and audio tracks into MP4',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/single offscreen|already exists/i.test(msg)) {
        throw err;
      }
    } finally {
      creatingOffscreenPromise = null;
    }
  })();

  return creatingOffscreenPromise;
}

function cleanupPendingDownload(downloadId: number): PendingDownloadWaiter | undefined {
  const waiter = pendingDownloads.get(downloadId);
  if (waiter) {
    if (waiter.pollTimer !== undefined) {
      clearInterval(waiter.pollTimer);
    }
    pendingDownloads.delete(downloadId);
  }
  return waiter;
}

async function checkDownloadStateById(downloadId: number): Promise<void> {
  const waiter = pendingDownloads.get(downloadId);
  if (!waiter) return;

  try {
    const results = await chrome.downloads.search({ id: downloadId });
    const item = results?.[0];
    if (!item) return;

    if (typeof item.bytesReceived === 'number' && waiter.onProgress) {
      const total = typeof item.totalBytes === 'number' && item.totalBytes > 0 ? item.totalBytes : undefined;
      waiter.onProgress(item.bytesReceived, total);
    }

    if (item.state === 'complete') {
      cleanupPendingDownload(downloadId)?.resolve();
    } else if (item.state === 'interrupted') {
      cleanupPendingDownload(downloadId)?.reject(
        new Error(item.error || 'Download interrupted'),
      );
    }
  } catch {
    // Ignore transient search errors during polling
  }
}

chrome.downloads.onChanged.addListener((delta) => {
  const waiter = pendingDownloads.get(delta.id);
  if (!waiter) return;

  if (delta.state?.current === 'complete') {
    cleanupPendingDownload(delta.id)?.resolve();
    return;
  }

  if (delta.state?.current === 'interrupted') {
    const errMsg = delta.error?.current || 'Download interrupted';
    cleanupPendingDownload(delta.id)?.reject(new Error(errMsg));
  }
});

async function startTrackedChromeDownload(
  options: { url: string; filename: string; conflictAction: 'uniquify' | 'overwrite' | 'prompt' },
  onProgress?: (bytesLoaded: number, bytesTotal?: number) => void,
  onChromeDownloadId?: (downloadId: number) => void,
): Promise<void> {
  const downloadId = await chrome.downloads.download({
    url: options.url,
    filename: options.filename,
    conflictAction: options.conflictAction,
  });

  if (typeof downloadId !== 'number') {
    throw new Error('chrome.downloads.download did not return a valid download ID.');
  }

  onChromeDownloadId?.(downloadId);

  await new Promise<void>((resolve, reject) => {
    const pollTimer = setInterval(() => {
      void checkDownloadStateById(downloadId);
    }, 1200);

    pendingDownloads.set(downloadId, {
      resolve,
      reject,
      onProgress,
      pollTimer,
    });

    // Check immediately in case blob/cached download finished synchronously
    void checkDownloadStateById(downloadId);
  });
}

async function muxDashStreamsViaOffscreen(params: MuxRequestParams): Promise<MuxResponse> {
  await ensureOffscreenDocument();
  muxProgressListeners.set(params.requestId, params.onProgress);

  const requestMsg: RuntimeMessage = {
    type: 'OFFSCREEN_MUX_VIDEO',
    requestId: params.requestId,
    videoUrl: params.videoUrl,
    audioUrl: params.audioUrl,
    mediaId: params.mediaId,
  };

  try {
    const response = await new Promise<MuxResponse>((resolve, reject) => {
      pendingMuxWaiters.set(params.requestId, resolve);

      chrome.runtime.sendMessage(requestMsg, (reply?: MuxResponse) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          pendingMuxWaiters.delete(params.requestId);
          reject(new Error(lastError.message || 'Failed to communicate with offscreen muxer.'));
          return;
        }
        if (reply && reply.type === 'OFFSCREEN_MUX_RESULT') {
          pendingMuxWaiters.delete(params.requestId);
          resolve(reply);
        }
      });
    });
    return response;
  } finally {
    pendingMuxWaiters.delete(params.requestId);
    muxProgressListeners.delete(params.requestId);
  }
}

async function revokeOffscreenObjectUrl(objectUrl: string): Promise<void> {
  try {
    await chrome.runtime.sendMessage({
      type: 'OFFSCREEN_REVOKE_URL',
      objectUrl,
    } satisfies RuntimeMessage);
  } catch {
    // Offscreen document may already be closed
  }
}

async function fetchMediaViaOffscreen(params: {
  requestId: string;
  url: string;
  fallbackUrls?: string[];
  mediaId: string;
  expectedType: MediaType;
  onProgress: FetchProgressListener;
}): Promise<AuthenticatedBlobFetchResult> {
  await ensureOffscreenDocument();
  fetchProgressListeners.set(params.requestId, params.onProgress);

  const requestMsg: RuntimeMessage = {
    type: 'OFFSCREEN_FETCH_MEDIA',
    requestId: params.requestId,
    url: params.url,
    fallbackUrls: params.fallbackUrls,
    mediaId: params.mediaId,
    expectedType: params.expectedType,
  };

  try {
    const response = await new Promise<OffscreenFetchResult>((resolve, reject) => {
      pendingFetchWaiters.set(params.requestId, resolve);

      chrome.runtime.sendMessage(requestMsg, (reply?: OffscreenFetchResult) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          pendingFetchWaiters.delete(params.requestId);
          reject(new Error(lastError.message || 'Failed to communicate with offscreen fetcher.'));
          return;
        }
        if (reply && reply.type === 'OFFSCREEN_FETCH_RESULT') {
          pendingFetchWaiters.delete(params.requestId);
          resolve(reply);
        }
      });
    });

    return {
      success: response.success,
      objectUrl: response.objectUrl,
      error: response.error,
      statusCode: response.statusCode,
    };
  } finally {
    pendingFetchWaiters.delete(params.requestId);
    fetchProgressListeners.delete(params.requestId);
  }
}

async function fetchTikTokBlobForTask(
  params: AuthenticatedBlobFetchParams,
): Promise<AuthenticatedBlobFetchResult> {
  let offscreenResult: AuthenticatedBlobFetchResult = { success: false };

  try {
    offscreenResult = await fetchMediaViaOffscreen({
      requestId: params.requestId,
      url: params.url,
      fallbackUrls: params.fallbackUrls,
      mediaId: params.item.id,
      expectedType: params.item.type,
      onProgress: params.onProgress,
    });
    if (offscreenResult.success && offscreenResult.objectUrl) {
      return { success: true, objectUrl: offscreenResult.objectUrl };
    }
  } catch (err) {
    offscreenResult = {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  let finalError = offscreenResult.error;
  let finalStatusCode = offscreenResult.statusCode;

  // Fallback: relay fetch through an open TikTok tab (same-site credentials + tt_chain_token)
  try {
    await ensureOffscreenDocument();
    const tabs = await chrome.tabs.query({ url: '*://*.tiktok.com/*' });
    const candidateTabs = [...tabs].sort(
      (a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)),
    );

    for (const tab of candidateTabs) {
      if (typeof tab.id !== 'number') continue;
      try {
        const relayResp = (await chrome.tabs.sendMessage(tab.id, {
          type: 'CMD_FETCH_MEDIA_RELAY',
          requestId: `${params.requestId}_relay_${tab.id}`,
          url: params.url,
          fallbackUrls: params.fallbackUrls,
          mediaId: params.item.id,
          expectedType: params.item.type,
        } satisfies RuntimeMessage)) as
          | (RuntimeResponse<{
              objectUrl?: string;
              blobSize?: number;
              mimeType?: string;
              statusCode?: number;
            }> & { objectUrl?: string })
          | undefined;

        const objectUrl = relayResp?.data?.objectUrl ?? relayResp?.objectUrl;
        if (relayResp?.ok && objectUrl) {
          return { success: true, objectUrl };
        }

        if (relayResp?.error) {
          finalError = relayResp.error;
        }
        if (typeof relayResp?.data?.statusCode === 'number') {
          finalStatusCode = relayResp.data.statusCode;
        }
      } catch (tabErr) {
        if (!finalError) {
          finalError = tabErr instanceof Error ? tabErr.message : String(tabErr);
        }
      }
    }
  } catch (err) {
    if (!finalError) {
      finalError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    success: false,
    statusCode: finalStatusCode,
    error: finalError || 'Failed to fetch TikTok media blob.',
  };
}

function markItemDownloadedInTabs(pageKey: string, mediaId: string, downloaded: boolean): void {
  for (const [, tabState] of tabStates) {
    if (tabState.pageContext?.pageKey !== pageKey) continue;
    let changed = false;
    tabState.items = tabState.items.map((item) => {
      if (item.id === mediaId && Boolean(item.alreadyDownloaded) !== downloaded) {
        changed = true;
        return { ...item, alreadyDownloaded: downloaded };
      }
      return item;
    });
    if (changed) {
      broadcastMessage({
        type: 'ITEMS_UPDATED',
        pageKey,
        items: tabState.items,
      });
    }
  }
}

async function syncDownloadedIdsToPageTabs(pageKey: string): Promise<string[]> {
  const ids = await historyDb.getDownloadedIds(pageKey);
  const msg: RuntimeMessage = {
    type: 'CMD_SYNC_DOWNLOADED_IDS',
    pageKey,
    downloadedIds: ids,
  };
  for (const [tabId, tabState] of tabStates) {
    if (tabState.pageContext?.pageKey === pageKey) {
      try {
        void chrome.tabs.sendMessage(tabId, msg).catch(() => {});
      } catch {
        // Ignore tabs without active receiver
      }
    }
  }
  return ids;
}

function schedulePersistQueueSnapshot(): void {
  if (persistQueueTimer !== null) {
    clearTimeout(persistQueueTimer);
  }
  persistQueueTimer = setTimeout(() => {
    persistQueueTimer = null;
    try {
      const snapshot = downloadQueue.getSerializableSnapshot();
      void chrome.storage.local
        .set({ [QUEUE_SNAPSHOT_STORAGE_KEY]: snapshot })
        .catch(() => {});
    } catch {
      // Ignore storage persistence errors
    }
  }, QUEUE_PERSIST_DEBOUNCE_MS);
}

async function ensureQueueHydrated(): Promise<void> {
  if (!queueHydratedPromise) {
    queueHydratedPromise = (async () => {
      await ensureSettingsLoaded();
      try {
        const stored = await chrome.storage.local.get(QUEUE_SNAPSHOT_STORAGE_KEY);
        const raw = stored?.[QUEUE_SNAPSHOT_STORAGE_KEY] as
          | { tasks?: DownloadTask[]; queuePaused?: boolean }
          | undefined;
        if (raw && Array.isArray(raw.tasks)) {
          downloadQueue.loadTasks(raw.tasks, Boolean(raw.queuePaused));
        }
      } catch {
        // Ignore storage read errors on startup
      }
    })();
  }
  await queueHydratedPromise;
}

const downloadQueue = new DownloadQueueManager({
  getSettings: () => currentSettings,
  getPageContext: (pageKey) => pageContextByPageKey.get(pageKey),
  resolvePhotoUrl: (item) => resolveFullResPhotoUrl(item),
  refreshMediaItem: (item) => refreshExpiredMediaItem(item),
  startDownload: startTrackedChromeDownload,
  cancelChromeDownload: async (downloadId) => {
    await chrome.downloads.cancel(downloadId);
    cleanupPendingDownload(downloadId)?.reject(new Error('USER_CANCELED'));
  },
  muxDashStreams: muxDashStreamsViaOffscreen,
  fetchAuthenticatedBlob: fetchTikTokBlobForTask,
  revokeObjectUrl: revokeOffscreenObjectUrl,
  onQueueUpdated: (tasks, queuePaused) => {
    schedulePersistQueueSnapshot();
    broadcastMessage({
      type: 'QUEUE_UPDATED',
      tasks,
      queuePaused,
    });
  },
  onTaskCompleted: async (task: DownloadTask) => {
    const pageCtx = pageContextByPageKey.get(task.pageKey);
    await historyDb.recordDownload({
      pageKey: task.pageKey,
      pageName: pageCtx?.pageName || task.item.pageName || task.pageKey,
      mediaId: task.mediaId,
      mediaType: task.mediaType,
      filename: task.filename,
      permalink: task.item.permalink,
      downloadedAt: task.completedAt ?? Date.now(),
    });

    markItemDownloadedInTabs(task.pageKey, task.mediaId, true);
    await syncDownloadedIdsToPageTabs(task.pageKey);

    const summaries = await historyDb.getPageHistorySummaries();
    broadcastMessage({
      type: 'HISTORY_UPDATED',
      summaries,
    });
  },
  onGuardTriggered: (alert) => {
    void handleGuardTriggered(alert);
  },
});

async function pauseAllActiveScans(): Promise<void> {
  for (const [tabId, tabState] of tabStates) {
    if (tabState.scanStatus.state === 'scanning') {
      tabState.scanStatus = {
        ...tabState.scanStatus,
        state: 'paused',
        updatedAt: Date.now(),
      };
      broadcastMessage({ type: 'SCAN_STATUS_EVENT', status: tabState.scanStatus });
      try {
        void chrome.tabs.sendMessage(tabId, { type: 'CMD_PAUSE_SCAN' } satisfies RuntimeMessage).catch(() => {});
      } catch {
        // Ignore unreachable tab
      }
    }
  }
}

async function handleGuardTriggered(
  incoming: Omit<GuardAlert, 'id' | 'triggeredAt'> & { id?: string; triggeredAt?: number },
): Promise<GuardAlert> {
  const alert: GuardAlert = {
    id: incoming.id || `guard_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reason: incoming.reason,
    platform: incoming.platform,
    url: incoming.url,
    statusCode: incoming.statusCode,
    tabId: incoming.tabId,
    triggeredAt: incoming.triggeredAt ?? Date.now(),
    autoPaused: true,
  };

  guardAlert = alert;
  await pauseAllActiveScans();
  downloadQueue.pause();
  if (batchJob.status === 'running') {
    pauseBatchJob();
  }
  broadcastMessage({
    type: 'GUARD_ALERT_UPDATED',
    guardAlert,
  });
  return alert;
}

async function closeTabSafely(tabId?: number): Promise<void> {
  if (typeof tabId !== 'number') return;
  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // Tab may already be closed
  }
}

function parseDateFilterBoundMs(dateStr: string | undefined, endOfDay: boolean): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const date = endOfDay
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999)
    : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  const ts = date.getTime();
  return Number.isNaN(ts) ? null : ts;
}

function filterBatchItems(
  items: MediaItem[],
  filter: ScanFilter,
  downloadedSet: ReadonlySet<string>,
): MediaItem[] {
  const allowedTypes = filter.mediaTypes.length > 0 ? new Set(filter.mediaTypes) : null;
  const fromMs = parseDateFilterBoundMs(filter.dateFrom, false);
  const toMs = parseDateFilterBoundMs(filter.dateTo, true);
  const minWidth = filter.minWidth && filter.minWidth > 0 ? filter.minWidth : 0;
  const minHeight = filter.minHeight && filter.minHeight > 0 ? filter.minHeight : 0;
  const minDurationSec =
    filter.minDurationSec && filter.minDurationSec > 0 ? filter.minDurationSec : 0;

  const matched: MediaItem[] = [];
  for (const item of items) {
    if (allowedTypes && !allowedTypes.has(item.type)) continue;
    if (filter.skipDownloaded && (item.alreadyDownloaded || downloadedSet.has(item.id))) {
      continue;
    }
    if (minWidth > 0 && item.width !== undefined && item.width < minWidth) continue;
    if (minHeight > 0 && item.height !== undefined && item.height < minHeight) continue;
    if (minDurationSec > 0 && item.durationSec !== undefined && item.durationSec < minDurationSec) {
      continue;
    }
    const itemTs = item.createdAt ?? item.discoveredAt;
    if (fromMs !== null && itemTs < fromMs) continue;
    if (toMs !== null && itemTs > toMs) continue;

    matched.push(item);
    if (filter.maxItems && filter.maxItems > 0 && matched.length >= filter.maxItems) {
      break;
    }
  }
  return matched;
}

async function waitWhileBatchPaused(runToken: number): Promise<void> {
  while (runToken === batchRunToken && batchJob.status === 'paused') {
    await new Promise<void>((resolve) => {
      batchResumeWaiters.push(resolve);
    });
  }
}

async function waitForTabLoadComplete(
  tabId: number,
  runToken: number,
  timeoutMs = BATCH_TAB_LOAD_TIMEOUT_MS,
): Promise<void> {
  try {
    const existing = await chrome.tabs.get(tabId);
    if (existing?.status === 'complete') {
      return;
    }
  } catch {
    throw new Error(`Batch tab ${tabId} closed before loading.`);
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      clearTimeout(timer);
      clearInterval(tokenPoll);
    };

    const finishOk = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const finishErr = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onUpdated = (updatedTabId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        finishOk();
      }
    };

    const onRemoved = (removedTabId: number) => {
      if (removedTabId === tabId) {
        finishErr(new Error(`Batch tab ${tabId} was closed.`));
      }
    };

    const timer = setTimeout(() => {
      // Allow scan attempt after timeout if tab still exists rather than failing prematurely
      finishOk();
    }, timeoutMs);

    const tokenPoll = setInterval(() => {
      if (runToken !== batchRunToken) {
        finishErr(new Error('Batch job stopped.'));
      }
    }, 300);

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}

async function waitForBatchScanCompletion(
  tabId: number,
  runToken: number,
  timeoutMs = BATCH_SCAN_TIMEOUT_MS,
): Promise<ScanStatus> {
  let activeElapsedMs = 0;
  let lastTick = Date.now();

  while (runToken === batchRunToken) {
    const tabState = tabStates.get(tabId);
    if (!tabState) {
      throw new Error(`Batch tab ${tabId} was closed.`);
    }

    const state = tabState.scanStatus.state;
    if (state === 'completed' || state === 'stopped' || state === 'error') {
      return tabState.scanStatus;
    }

    const now = Date.now();
    if (batchJob.status === 'running') {
      activeElapsedMs += now - lastTick;
    }
    lastTick = now;

    if (activeElapsedMs >= timeoutMs) {
      try {
        await forwardCommandToTab(tabId, { type: 'CMD_STOP_SCAN' });
      } catch {
        // Ignore stop errors on timeout
      }
      return tabStates.get(tabId)?.scanStatus ?? createIdleScanStatus(tabId);
    }

    await new Promise<void>((resolve) => {
      const waiterTimer = setTimeout(() => {
        if (batchScanWaiters.get(tabId) === onNotify) {
          batchScanWaiters.delete(tabId);
        }
        resolve();
      }, 450);
      const onNotify = () => {
        clearTimeout(waiterTimer);
        resolve();
      };
      batchScanWaiters.set(tabId, onNotify);
    });
  }

  throw new Error('Batch job stopped.');
}

async function runBatchJobLoop(runToken: number): Promise<void> {
  for (let i = 0; i < batchJob.entries.length; i += 1) {
    if (runToken !== batchRunToken) return;
    await waitWhileBatchPaused(runToken);
    if (runToken !== batchRunToken) return;

    const entry = batchJob.entries[i];
    if (!entry || entry.status !== 'pending') continue;

    batchJob.currentIndex = i;
    entry.status = 'scanning';
    entry.startedAt = Date.now();
    entry.error = undefined;
    emitBatchJobUpdated();

    let createdTabId: number | undefined;

    try {
      const tab = await chrome.tabs.create({ url: entry.url, active: false });
      if (typeof tab?.id !== 'number') {
        throw new Error('Failed to create background tab.');
      }

      createdTabId = tab.id;
      batchActiveTabId = createdTabId;
      entry.tabId = createdTabId;
      emitBatchJobUpdated();

      if (runToken !== batchRunToken) return;

      await waitForTabLoadComplete(createdTabId, runToken);
      if (runToken !== batchRunToken) return;

      await waitWhileBatchPaused(runToken);
      if (runToken !== batchRunToken) return;

      await sleepMs(BATCH_HYDRATION_WAIT_MS);
      if (runToken !== batchRunToken) return;
      await waitWhileBatchPaused(runToken);
      if (runToken !== batchRunToken) return;

      const tabState = getOrCreateTabState(createdTabId);
      if (!tabState.pageContext) {
        try {
          const liveTab = await chrome.tabs.get(createdTabId);
          if (liveTab?.url) {
            const detected = detectPageContext(liveTab.url, liveTab.title);
            tabState.pageContext = { ...detected, tabId: createdTabId };
            if (isSupportedPageContext(detected)) {
              pageContextByPageKey.set(detected.pageKey, tabState.pageContext);
            }
          }
        } catch {
          // Ignore tab lookup failure
        }
      }

      if (tabState.pageContext) {
        entry.platform = tabState.pageContext.platform;
        entry.pageKey = tabState.pageContext.pageKey;
        entry.pageName = tabState.pageContext.pageName;
        if (tabState.pageContext.pageKey) {
          await syncDownloadedIdsToPageTabs(tabState.pageContext.pageKey);
        }
        emitBatchJobUpdated();
      }

      const scanFilter: ScanFilter = batchJob.filter
        ? { ...batchJob.filter, mediaTypes: [...batchJob.filter.mediaTypes] }
        : {
            mediaTypes: ['photo', 'video', 'reel'],
            skipDownloaded: currentSettings.skipDownloaded,
          };

      tabState.scanStatus = {
        ...tabState.scanStatus,
        state: 'scanning',
        tabId: createdTabId,
        pageKey: tabState.pageContext?.pageKey,
        startedAt: Date.now(),
        updatedAt: Date.now(),
        error: undefined,
      };
      broadcastMessage({ type: 'SCAN_STATUS_EVENT', status: tabState.scanStatus });

      try {
        await forwardCommandToTab(createdTabId, {
          type: 'CMD_START_SCAN',
          filter: scanFilter,
          settings: currentSettings,
        });
      } catch {
        // Content script may still be initializing; wait briefly and retry once
        await sleepMs(900);
        if (runToken !== batchRunToken) return;
        await forwardCommandToTab(createdTabId, {
          type: 'CMD_START_SCAN',
          filter: scanFilter,
          settings: currentSettings,
        });
      }

      const finalScanStatus = await waitForBatchScanCompletion(createdTabId, runToken);
      if (runToken !== batchRunToken) return;

      const liveTabState = tabStates.get(createdTabId);
      const discovered = liveTabState?.items ?? [];
      const resolvedPageKey = liveTabState?.pageContext?.pageKey ?? entry.pageKey;
      const downloadedIds = resolvedPageKey ? await historyDb.getDownloadedIds(resolvedPageKey) : [];
      const downloadedSet = new Set(downloadedIds);
      const matchedItems = filterBatchItems(discovered, scanFilter, downloadedSet);

      entry.discoveredCount = matchedItems.length;
      if (batchJob.autoDownload && matchedItems.length > 0) {
        const enqueued = downloadQueue.enqueue(matchedItems, liveTabState?.pageContext);
        entry.enqueuedCount = enqueued.length;
      } else {
        entry.enqueuedCount = 0;
      }

      if (finalScanStatus.state === 'error') {
        entry.status = 'failed';
        entry.error = finalScanStatus.error || 'Scan failed';
      } else {
        entry.status = 'completed';
      }
      entry.completedAt = Date.now();
    } catch (err) {
      if (runToken !== batchRunToken) return;
      entry.status = 'failed';
      entry.error = err instanceof Error ? err.message : String(err);
      entry.completedAt = Date.now();
    } finally {
      if (typeof createdTabId === 'number') {
        batchScanWaiters.delete(createdTabId);
        if (batchActiveTabId === createdTabId) {
          batchActiveTabId = undefined;
        }
        await closeTabSafely(createdTabId);
        entry.tabId = undefined;
      }
      if (runToken === batchRunToken) {
        emitBatchJobUpdated();
      }
    }

    if (i < batchJob.entries.length - 1 && runToken === batchRunToken) {
      const delayMs = Math.max(0, currentSettings.downloadDelayMs || 0);
      if (delayMs > 0) {
        await sleepMs(delayMs);
      }
    }
  }

  if (runToken === batchRunToken) {
    batchJob.status = 'completed';
    batchJob.completedAt = Date.now();
    emitBatchJobUpdated();
  }
}

async function startBatchJob(
  rawUrls: string[],
  filter: ScanFilter,
  autoDownload = true,
): Promise<BatchJobState> {
  const parsedUrls = parseBatchUrlsInput(rawUrls.join('\n'));
  if (parsedUrls.length === 0) {
    throw new Error('No valid Facebook, Instagram, or TikTok URLs provided.');
  }

  // Stop any prior batch loop and close leftover temporary tab
  batchRunToken += 1;
  const previousTabId = batchActiveTabId;
  batchActiveTabId = undefined;
  resolveBatchResumeWaiters();
  if (typeof previousTabId === 'number') {
    await closeTabSafely(previousTabId);
  }

  const now = Date.now();
  const entries: BatchUrlEntry[] = parsedUrls.map((url, idx) => {
    const detected = detectPageContext(url);
    return {
      id: `batch_${now}_${idx + 1}`,
      url,
      platform: isSupportedPageContext(detected) ? detected.platform : undefined,
      pageKey: isSupportedPageContext(detected) ? detected.pageKey : undefined,
      pageName: isSupportedPageContext(detected) ? detected.pageName : undefined,
      status: 'pending',
      discoveredCount: 0,
    };
  });

  batchJob = {
    status: 'running',
    entries,
    currentIndex: 0,
    autoDownload,
    filter: { ...filter, mediaTypes: [...filter.mediaTypes] },
    startedAt: now,
    updatedAt: now,
  };

  emitBatchJobUpdated();
  const runToken = batchRunToken;
  void runBatchJobLoop(runToken);
  return cloneBatchJobState();
}

function pauseBatchJob(): BatchJobState {
  if (batchJob.status !== 'running') {
    return cloneBatchJobState();
  }
  batchJob.status = 'paused';
  if (typeof batchActiveTabId === 'number') {
    try {
      void chrome.tabs
        .sendMessage(batchActiveTabId, { type: 'CMD_PAUSE_SCAN' } satisfies RuntimeMessage)
        .catch(() => {});
    } catch {
      // Ignore unreachable tab
    }
  }
  emitBatchJobUpdated();
  return cloneBatchJobState();
}

function resumeBatchJob(): BatchJobState {
  if (batchJob.status !== 'paused') {
    return cloneBatchJobState();
  }
  batchJob.status = 'running';
  if (typeof batchActiveTabId === 'number') {
    try {
      void chrome.tabs
        .sendMessage(batchActiveTabId, { type: 'CMD_RESUME_SCAN' } satisfies RuntimeMessage)
        .catch(() => {});
    } catch {
      // Ignore unreachable tab
    }
  }
  emitBatchJobUpdated();
  resolveBatchResumeWaiters();
  return cloneBatchJobState();
}

async function stopBatchJob(): Promise<BatchJobState> {
  batchRunToken += 1;
  const activeTabId = batchActiveTabId;
  batchActiveTabId = undefined;

  if (typeof activeTabId === 'number') {
    try {
      void chrome.tabs
        .sendMessage(activeTabId, { type: 'CMD_STOP_SCAN' } satisfies RuntimeMessage)
        .catch(() => {});
    } catch {
      // Ignore unreachable tab
    }
    notifyBatchScanWaiter(activeTabId);
    await closeTabSafely(activeTabId);
  }

  const now = Date.now();
  batchJob.entries = batchJob.entries.map((entry) =>
    entry.status === 'pending' || entry.status === 'scanning'
      ? { ...entry, status: 'cancelled', tabId: undefined, completedAt: now }
      : entry,
  );
  if (batchJob.status === 'running' || batchJob.status === 'paused') {
    batchJob.status = 'stopped';
    batchJob.completedAt = now;
  }

  resolveBatchResumeWaiters();
  emitBatchJobUpdated();
  return cloneBatchJobState();
}

async function clearBatchJob(): Promise<BatchJobState> {
  batchRunToken += 1;
  const activeTabId = batchActiveTabId;
  batchActiveTabId = undefined;
  if (typeof activeTabId === 'number') {
    notifyBatchScanWaiter(activeTabId);
    await closeTabSafely(activeTabId);
  }
  batchJob = createEmptyBatchJobState();
  resolveBatchResumeWaiters();
  emitBatchJobUpdated();
  return cloneBatchJobState();
}

const TIKTOK_DNR_RULE_ID = 1001;

async function setupTikTokDnrRules(): Promise<void> {
  try {
    if (!chrome?.declarativeNetRequest?.updateDynamicRules) {
      return;
    }
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [TIKTOK_DNR_RULE_ID],
      addRules: [
        {
          id: TIKTOK_DNR_RULE_ID,
          priority: 1,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              {
                header: 'Referer',
                operation: 'set',
                value: 'https://www.tiktok.com/',
              },
              {
                header: 'Origin',
                operation: 'set',
                value: 'https://www.tiktok.com',
              },
            ],
          },
          condition: {
            requestDomains: [
              'tiktok.com',
              'tiktokcdn.com',
              'tiktokcdn-us.com',
              'tiktokv.com',
              'ibytedtos.com',
              'byteoversea.com',
              'muscdn.com',
            ],
            excludedRequestDomains: ['www.tiktok.com'],
            resourceTypes: ['xmlhttprequest', 'media', 'image', 'other'],
          },
        },
      ],
    });
  } catch {
    // Ignore in environments or test mocks where declarativeNetRequest is unavailable
  }
}

function configureSidePanelBehavior(): void {
  try {
    void chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {});
  } catch {
    // Ignore in environments where sidePanel is unavailable
  }
}

configureSidePanelBehavior();
void setupTikTokDnrRules();
void ensureQueueHydrated();

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanelBehavior();
  void setupTikTokDnrRules();
  void ensureQueueHydrated();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanelBehavior();
  void setupTikTokDnrRules();
  void ensureQueueHydrated();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabStates.delete(tabId);
  notifyBatchScanWaiter(tabId);
});

async function resolveTargetTabId(explicitTabId?: number, senderTabId?: number): Promise<number | undefined> {
  if (typeof explicitTabId === 'number') return explicitTabId;
  if (typeof senderTabId === 'number') return senderTabId;
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return activeTab?.id;
  } catch {
    return undefined;
  }
}

async function buildStateSnapshot(tabId?: number): Promise<ExtensionStateSnapshot> {
  await ensureQueueHydrated();

  let pageContext: PageContext | null = null;
  let items: MediaItem[] = [];
  let scanStatus: ScanStatus = createIdleScanStatus(tabId);

  if (typeof tabId === 'number') {
    const tabState = getOrCreateTabState(tabId);
    if (!tabState.pageContext) {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab?.url) {
          const detected = detectPageContext(tab.url, tab.title);
          tabState.pageContext = { ...detected, tabId };
          if (isSupportedPageContext(detected)) {
            pageContextByPageKey.set(detected.pageKey, tabState.pageContext);
          }
        }
      } catch {
        // Tab may not exist
      }
    }
    pageContext = tabState.pageContext;
    items = tabState.items;
    scanStatus = tabState.scanStatus;
  }

  const pageKey = pageContext?.pageKey;
  const downloadedIds = pageKey ? await historyDb.getDownloadedIds(pageKey) : [];
  if (pageKey && items.length > 0) {
    const downloadedSet = new Set(downloadedIds);
    items = items.map((item) => ({
      ...item,
      alreadyDownloaded: downloadedSet.has(item.id),
    }));
    if (typeof tabId === 'number') {
      getOrCreateTabState(tabId).items = items;
    }
  }

  return {
    pageContext,
    items,
    scanStatus,
    queue: downloadQueue.getTasks(),
    queuePaused: downloadQueue.isPaused(),
    settings: currentSettings,
    downloadedIds,
    guardAlert,
    batchJob: cloneBatchJobState(),
  };
}

async function forwardCommandToTab(tabId: number, command: RuntimeMessage): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, command);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Unable to reach page content script on tab ${tabId}. Try reloading the tab. (${msg})`,
    );
  }
}

async function handleRuntimeMessage(
  message: RuntimeMessage,
  sender: chrome.runtime.MessageSender,
): Promise<RuntimeResponse<unknown> | void> {
  await ensureQueueHydrated();

  switch (message.type) {
    case 'GET_STATE': {
      const tabId = await resolveTargetTabId(message.tabId, sender.tab?.id);
      const snapshot = await buildStateSnapshot(tabId);
      return { ok: true, data: snapshot };
    }

    case 'UPDATE_SETTINGS': {
      currentSettings = createDefaultSettings({
        ...currentSettings,
        ...message.settings,
      });
      await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: currentSettings });
      const activeTabId = await resolveTargetTabId(undefined, sender.tab?.id);
      const snapshot = await buildStateSnapshot(activeTabId);
      broadcastMessage({ type: 'STATE_SYNC', state: snapshot });
      return { ok: true, data: currentSettings };
    }

    case 'START_SCAN': {
      const tabState = getOrCreateTabState(message.tabId);
      if (tabState.pageContext?.pageKey) {
        await syncDownloadedIdsToPageTabs(tabState.pageContext.pageKey);
      }
      tabState.scanStatus = {
        ...tabState.scanStatus,
        state: 'scanning',
        tabId: message.tabId,
        pageKey: tabState.pageContext?.pageKey,
        startedAt: tabState.scanStatus.startedAt ?? Date.now(),
        updatedAt: Date.now(),
        error: undefined,
      };
      broadcastMessage({ type: 'SCAN_STATUS_EVENT', status: tabState.scanStatus });
      await forwardCommandToTab(message.tabId, {
        type: 'CMD_START_SCAN',
        filter: message.filter,
        settings: currentSettings,
      });
      return { ok: true };
    }

    case 'PAUSE_SCAN': {
      await forwardCommandToTab(message.tabId, { type: 'CMD_PAUSE_SCAN' });
      return { ok: true };
    }

    case 'RESUME_SCAN': {
      await forwardCommandToTab(message.tabId, { type: 'CMD_RESUME_SCAN' });
      return { ok: true };
    }

    case 'STOP_SCAN': {
      await forwardCommandToTab(message.tabId, { type: 'CMD_STOP_SCAN' });
      return { ok: true };
    }

    case 'CLEAR_DISCOVERED': {
      const tabId = await resolveTargetTabId(message.tabId, sender.tab?.id);
      if (typeof tabId === 'number') {
        const tabState = getOrCreateTabState(tabId);
        const targetPageKey = message.pageKey || tabState.pageContext?.pageKey || 'unknown';
        tabState.items = [];
        tabState.scanStatus = {
          ...tabState.scanStatus,
          discoveredCount: 0,
          newCount: 0,
          updatedAt: Date.now(),
        };
        broadcastMessage({
          type: 'ITEMS_UPDATED',
          pageKey: targetPageKey,
          items: [],
        });
        broadcastMessage({
          type: 'SCAN_STATUS_EVENT',
          status: tabState.scanStatus,
        });
      } else if (message.pageKey) {
        for (const [, tabState] of tabStates) {
          if (tabState.pageContext?.pageKey === message.pageKey) {
            tabState.items = [];
            tabState.scanStatus = {
              ...tabState.scanStatus,
              discoveredCount: 0,
              newCount: 0,
              updatedAt: Date.now(),
            };
          }
        }
        broadcastMessage({
          type: 'ITEMS_UPDATED',
          pageKey: message.pageKey,
          items: [],
        });
      }
      return { ok: true };
    }

    case 'MEDIA_DISCOVERED': {
      const tabId = sender.tab?.id;
      const incomingPageCtx: PageContext = {
        ...message.pageContext,
        tabId,
      };
      if (isSupportedPageContext(incomingPageCtx)) {
        pageContextByPageKey.set(incomingPageCtx.pageKey, incomingPageCtx);
      }

      const downloadedIds = await historyDb.getDownloadedIds(incomingPageCtx.pageKey);
      const downloadedSet = new Set(downloadedIds);
      const taggedIncoming = message.items.map((item) => ({
        ...item,
        pageKey: item.pageKey || incomingPageCtx.pageKey,
        pageName: item.pageName || incomingPageCtx.pageName,
        alreadyDownloaded: Boolean(item.alreadyDownloaded || downloadedSet.has(item.id)),
      }));

      if (typeof tabId === 'number') {
        const tabState = getOrCreateTabState(tabId);
        if (tabState.pageContext && tabState.pageContext.pageKey !== incomingPageCtx.pageKey) {
          tabState.items = [];
        }
        tabState.pageContext = incomingPageCtx;
        const merged = mergeMediaItems(tabState.items, taggedIncoming);
        tabState.items = merged.items.map((item) => ({
          ...item,
          alreadyDownloaded: Boolean(item.alreadyDownloaded || downloadedSet.has(item.id)),
        }));
        broadcastMessage({
          type: 'ITEMS_UPDATED',
          pageKey: incomingPageCtx.pageKey,
          items: tabState.items,
        });
        return {
          ok: true,
          data: {
            addedCount: merged.addedCount,
            totalCount: tabState.items.length,
          },
        };
      }

      broadcastMessage({
        type: 'ITEMS_UPDATED',
        pageKey: incomingPageCtx.pageKey,
        items: taggedIncoming,
      });
      return { ok: true, data: { addedCount: taggedIncoming.length, totalCount: taggedIncoming.length } };
    }

    case 'PAGE_CONTEXT_CHANGED': {
      const tabId = sender.tab?.id;
      const nextCtx: PageContext = { ...message.pageContext, tabId };
      if (isSupportedPageContext(nextCtx)) {
        pageContextByPageKey.set(nextCtx.pageKey, nextCtx);
      }

      if (typeof tabId === 'number') {
        const tabState = getOrCreateTabState(tabId);
        const pageChanged = tabState.pageContext?.pageKey !== nextCtx.pageKey;
        tabState.pageContext = nextCtx;
        if (pageChanged) {
          tabState.items = [];
          tabState.scanStatus = createIdleScanStatus(tabId, nextCtx.pageKey);
        }
        await syncDownloadedIdsToPageTabs(nextCtx.pageKey);
        const snapshot = await buildStateSnapshot(tabId);
        broadcastMessage({ type: 'STATE_SYNC', state: snapshot });
      }
      return { ok: true };
    }

    case 'SCAN_STATUS_UPDATE': {
      const tabId = message.status.tabId ?? sender.tab?.id;
      const updatedStatus: ScanStatus = {
        ...message.status,
        tabId,
        updatedAt: Date.now(),
      };
      if (typeof tabId === 'number') {
        const tabState = getOrCreateTabState(tabId);
        tabState.scanStatus = updatedStatus;
        if (
          updatedStatus.state === 'completed' ||
          updatedStatus.state === 'stopped' ||
          updatedStatus.state === 'error'
        ) {
          notifyBatchScanWaiter(tabId);
        }
      }
      broadcastMessage({ type: 'SCAN_STATUS_EVENT', status: updatedStatus });
      return { ok: true };
    }

    case 'GUARD_TRIGGERED': {
      const alert = await handleGuardTriggered({
        reason: message.reason,
        platform: message.platform,
        statusCode: message.statusCode,
        url: message.url,
        tabId: message.tabId ?? sender.tab?.id,
      });
      return { ok: true, data: alert };
    }

    case 'DISMISS_GUARD_ALERT': {
      guardAlert = null;
      broadcastMessage({
        type: 'GUARD_ALERT_UPDATED',
        guardAlert: null,
      });
      return { ok: true };
    }

    case 'START_BATCH_URLS': {
      const nextBatch = await startBatchJob(
        message.urls,
        message.filter,
        message.autoDownload ?? true,
      );
      return { ok: true, data: nextBatch };
    }

    case 'PAUSE_BATCH_URLS': {
      return { ok: true, data: pauseBatchJob() };
    }

    case 'RESUME_BATCH_URLS': {
      return { ok: true, data: resumeBatchJob() };
    }

    case 'STOP_BATCH_URLS': {
      const stopped = await stopBatchJob();
      return { ok: true, data: stopped };
    }

    case 'CLEAR_BATCH_URLS': {
      const cleared = await clearBatchJob();
      return { ok: true, data: cleared };
    }

    case 'ENQUEUE_DOWNLOADS': {
      let pageContext = message.pageContext;
      if (!pageContext && typeof sender.tab?.id === 'number') {
        pageContext = tabStates.get(sender.tab.id)?.pageContext ?? undefined;
      }
      if (isSupportedPageContext(pageContext)) {
        pageContextByPageKey.set(pageContext.pageKey, pageContext);
      }
      const added = downloadQueue.enqueue(message.items, pageContext);
      return { ok: true, data: added };
    }

    case 'DOWNLOAD_SINGLE': {
      let pageContext = message.pageContext;
      if (!pageContext && typeof sender.tab?.id === 'number') {
        pageContext = tabStates.get(sender.tab.id)?.pageContext ?? undefined;
      }
      if (!pageContext) {
        pageContext = pageContextByPageKey.get(message.item.pageKey);
      }
      if (isSupportedPageContext(pageContext)) {
        pageContextByPageKey.set(pageContext.pageKey, pageContext);
      }
      const added = downloadQueue.enqueue([message.item], pageContext);
      return { ok: true, data: added };
    }

    case 'PAUSE_QUEUE': {
      downloadQueue.pause();
      return { ok: true };
    }

    case 'RESUME_QUEUE': {
      downloadQueue.resume();
      return { ok: true };
    }

    case 'CANCEL_DOWNLOAD': {
      const cancelled = await downloadQueue.cancel(message.taskId);
      return { ok: true, data: cancelled };
    }

    case 'CLEAR_COMPLETED_DOWNLOADS': {
      downloadQueue.clearCompleted();
      return { ok: true };
    }

    case 'RETRY_FAILED_DOWNLOADS': {
      const retried = downloadQueue.retryFailed();
      return { ok: true, data: retried };
    }

    case 'GET_HISTORY_SUMMARIES': {
      const summaries = await historyDb.getPageHistorySummaries();
      return { ok: true, data: summaries };
    }

    case 'GET_DOWNLOADED_IDS': {
      const ids = await historyDb.getDownloadedIds(message.pageKey);
      return { ok: true, data: ids };
    }

    case 'CLEAR_HISTORY': {
      if (message.pageKey) {
        await historyDb.clearPageHistory(message.pageKey);
        for (const [, tabState] of tabStates) {
          if (tabState.pageContext?.pageKey === message.pageKey) {
            tabState.items = tabState.items.map((item) => ({
              ...item,
              alreadyDownloaded: false,
            }));
            broadcastMessage({
              type: 'ITEMS_UPDATED',
              pageKey: message.pageKey,
              items: tabState.items,
            });
          }
        }
        await syncDownloadedIdsToPageTabs(message.pageKey);
      } else {
        await historyDb.clearAllHistory();
        const affectedPageKeys = new Set<string>();
        for (const [, tabState] of tabStates) {
          const pk = tabState.pageContext?.pageKey;
          if (pk) {
            affectedPageKeys.add(pk);
            tabState.items = tabState.items.map((item) => ({
              ...item,
              alreadyDownloaded: false,
            }));
            broadcastMessage({
              type: 'ITEMS_UPDATED',
              pageKey: pk,
              items: tabState.items,
            });
          }
        }
        for (const pk of affectedPageKeys) {
          await syncDownloadedIdsToPageTabs(pk);
        }
      }

      const summaries = await historyDb.getPageHistorySummaries();
      broadcastMessage({ type: 'HISTORY_UPDATED', summaries });
      return { ok: true, data: summaries };
    }

    case 'OPEN_SIDEPANEL': {
      let windowId = sender.tab?.windowId;
      if (typeof windowId !== 'number') {
        const win = await chrome.windows.getLastFocused();
        windowId = win?.id;
      }
      if (typeof windowId !== 'number') {
        return { ok: false, error: 'Unable to determine target browser window.' };
      }
      await chrome.sidePanel.open({ windowId });
      return { ok: true };
    }

    case 'OFFSCREEN_MUX_PROGRESS': {
      const listener = muxProgressListeners.get(message.requestId);
      listener?.(message.progress);
      return;
    }

    case 'OFFSCREEN_MUX_RESULT': {
      const waiter = pendingMuxWaiters.get(message.requestId);
      if (waiter) {
        pendingMuxWaiters.delete(message.requestId);
        waiter(message);
      }
      return;
    }

    case 'OFFSCREEN_FETCH_PROGRESS': {
      const listener = fetchProgressListeners.get(message.requestId);
      listener?.(message.progress, message.bytesLoaded, message.bytesTotal);
      return;
    }

    case 'OFFSCREEN_FETCH_RESULT': {
      const waiter = pendingFetchWaiters.get(message.requestId);
      if (waiter) {
        pendingFetchWaiters.delete(message.requestId);
        waiter(message);
      }
      return;
    }

    default:
      return;
  }
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse): boolean | void => {
    if (!message || typeof message !== 'object' || !('type' in message)) {
      return;
    }

    // Messages handled by Offscreen / Content / SidePanel, or fire-and-forget broadcasts
    if (
      message.type === 'OFFSCREEN_MUX_VIDEO' ||
      message.type === 'OFFSCREEN_FETCH_MEDIA' ||
      message.type === 'OFFSCREEN_RELAY_CHUNK' ||
      message.type === 'OFFSCREEN_RELAY_COMPLETE' ||
      message.type === 'OFFSCREEN_REVOKE_URL' ||
      message.type === 'STATE_SYNC' ||
      message.type === 'ITEMS_UPDATED' ||
      message.type === 'SCAN_STATUS_EVENT' ||
      message.type === 'QUEUE_UPDATED' ||
      message.type === 'HISTORY_UPDATED' ||
      message.type === 'GUARD_ALERT_UPDATED' ||
      message.type === 'BATCH_JOB_UPDATED' ||
      message.type.startsWith('CMD_')
    ) {
      return;
    }

    if (
      message.type === 'OFFSCREEN_MUX_PROGRESS' ||
      message.type === 'OFFSCREEN_MUX_RESULT' ||
      message.type === 'OFFSCREEN_FETCH_PROGRESS' ||
      message.type === 'OFFSCREEN_FETCH_RESULT'
    ) {
      void handleRuntimeMessage(message, sender);
      return;
    }

    void handleRuntimeMessage(message, sender)
      .then((res) => {
        if (res !== undefined) {
          try {
            sendResponse(res);
          } catch {
            // Ignore closed port
          }
        }
      })
      .catch((err) => {
        try {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          } satisfies RuntimeResponse);
        } catch {
          // Ignore closed port
        }
      });

    return true;
  },
);
