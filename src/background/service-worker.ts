import { historyDb } from '@shared/db';
import type {
  DownloadTask,
  ExtensionSettings,
  ExtensionStateSnapshot,
  MediaItem,
  PageContext,
  RuntimeMessage,
  RuntimeResponse,
  ScanStatus,
} from '@shared/types';
import {
  createDefaultSettings,
  detectPageContext,
  isSupportedPageContext,
  mergeMediaItems,
} from '@shared/utils';
import {
  DownloadQueueManager,
  type MuxRequestParams,
  type MuxResponse,
  resolveFullResPhotoUrl,
} from './queue';

const SETTINGS_STORAGE_KEY = 'fb_bd_settings';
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

let currentSettings: ExtensionSettings = createDefaultSettings();
let settingsLoadedPromise: Promise<void> | null = null;
let creatingOffscreenPromise: Promise<void> | null = null;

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
        justification: 'Mux separate DASH video and audio tracks into MP4',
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

const downloadQueue = new DownloadQueueManager({
  getSettings: () => currentSettings,
  getPageContext: (pageKey) => pageContextByPageKey.get(pageKey),
  resolvePhotoUrl: (item) => resolveFullResPhotoUrl(item),
  startDownload: startTrackedChromeDownload,
  cancelChromeDownload: async (downloadId) => {
    await chrome.downloads.cancel(downloadId);
    cleanupPendingDownload(downloadId)?.reject(new Error('USER_CANCELED'));
  },
  muxDashStreams: muxDashStreamsViaOffscreen,
  revokeObjectUrl: revokeOffscreenObjectUrl,
  onQueueUpdated: (tasks, queuePaused) => {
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
});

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

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanelBehavior();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabStates.delete(tabId);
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
  await ensureSettingsLoaded();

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
  await ensureSettingsLoaded();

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
      }
      broadcastMessage({ type: 'SCAN_STATUS_EVENT', status: updatedStatus });
      return { ok: true };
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
      message.type === 'OFFSCREEN_REVOKE_URL' ||
      message.type === 'STATE_SYNC' ||
      message.type === 'ITEMS_UPDATED' ||
      message.type === 'SCAN_STATUS_EVENT' ||
      message.type === 'QUEUE_UPDATED' ||
      message.type === 'HISTORY_UPDATED' ||
      message.type.startsWith('CMD_')
    ) {
      return;
    }

    if (message.type === 'OFFSCREEN_MUX_PROGRESS' || message.type === 'OFFSCREEN_MUX_RESULT') {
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
