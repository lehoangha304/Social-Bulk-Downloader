import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Layers,
  Play,
  ScanSearch,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { t, type TranslationKey } from '@shared/i18n';
import type {
  BatchJobState,
  DownloadTask,
  ExtensionSettings,
  ExtensionStateSnapshot,
  GuardAlert,
  GuardReason,
  MediaItem,
  PageContext,
  PageHistorySummary,
  RuntimeMessage,
  ScanFilter,
  ScanStatus,
} from '@shared/types';
import { createDefaultSettings } from '@shared/utils';
import { BatchTab } from './components/BatchTab';
import { Header } from './components/Header';
import { QueueTab } from './components/QueueTab';
import { ScanTab } from './components/ScanTab';
import { SettingsTab } from './components/SettingsTab';
import { uiText } from './localI18n';
import {
  BATCH_TIP_STORAGE_KEY,
  getActiveTabId,
  sendRuntimeMessage,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from './utils';

type ActiveTab = 'scan' | 'batch' | 'queue' | 'settings';

const INITIAL_SCAN_STATUS: ScanStatus = {
  state: 'idle',
  discoveredCount: 0,
  newCount: 0,
  scrollCount: 0,
  stagnantScrolls: 0,
  updatedAt: Date.now(),
};

const INITIAL_BATCH_JOB: BatchJobState = {
  status: 'idle',
  entries: [],
  currentIndex: -1,
  autoDownload: true,
  updatedAt: Date.now(),
};

const GUARD_REASON_KEY_MAP: Record<GuardReason, TranslationKey> = {
  rate_limit_429: 'guardReasonRateLimit',
  checkpoint: 'guardReasonCheckpoint',
  login_wall: 'guardReasonLoginWall',
  captcha: 'guardCaptcha',
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [settings, setSettings] = useState<ExtensionSettings>(() => createDefaultSettings());
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(INITIAL_SCAN_STATUS);
  const [queue, setQueue] = useState<DownloadTask[]>([]);
  const [queuePaused, setQueuePaused] = useState(false);
  const [guardAlert, setGuardAlert] = useState<GuardAlert | null>(null);
  const [batchJob, setBatchJob] = useState<BatchJobState>(INITIAL_BATCH_JOB);
  const [historySummaries, setHistorySummaries] = useState<PageHistorySummary[]>([]);

  const [scanFilter, setScanFilter] = useState<ScanFilter>({
    mediaTypes: ['photo', 'video', 'reel', 'audio'],
    skipDownloaded: true,
    maxItems: 200,
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [batchErrorBanner, setBatchErrorBanner] = useState<string | null>(null);
  const [savedIndicator, setSavedIndicator] = useState(false);
  const [batchTipSeen, setBatchTipSeen] = useState(false);
  const [pendingBatchDownload, setPendingBatchDownload] = useState<MediaItem[] | null>(null);

  const activeTabIdRef = useRef<number | undefined>(undefined);
  const pageContextRef = useRef<PageContext | null>(null);
  const savedTimerRef = useRef<number | undefined>(undefined);
  const languageRef = useRef(settings.language);

  useEffect(() => {
    pageContextRef.current = pageContext;
  }, [pageContext]);

  useEffect(() => {
    languageRef.current = settings.language;
  }, [settings.language]);

  // Theme initialization & persistence
  useEffect(() => {
    let mounted = true;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local
        .get([THEME_STORAGE_KEY, BATCH_TIP_STORAGE_KEY])
        .then((res) => {
          if (!mounted) return;
          const stored = res?.[THEME_STORAGE_KEY];
          if (stored === 'dark' || stored === 'light') {
            setTheme(stored);
          } else {
            setTheme(prefersDark ? 'dark' : 'light');
          }
          setBatchTipSeen(Boolean(res?.[BATCH_TIP_STORAGE_KEY]));
        })
        .catch(() => {
          if (mounted) setTheme(prefersDark ? 'dark' : 'light');
        });
    } else if (prefersDark) {
      setTheme('dark');
    }

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const applySnapshot = useCallback((snapshot: ExtensionStateSnapshot) => {
    const prevKey = pageContextRef.current?.pageKey;
    const nextKey = snapshot.pageContext?.pageKey;

    setPageContext(snapshot.pageContext);
    setItems(snapshot.items);
    setScanStatus(snapshot.scanStatus);
    setQueue(snapshot.queue);
    setQueuePaused(snapshot.queuePaused);
    setSettings(snapshot.settings);
    setDownloadedIds(snapshot.downloadedIds);
    setGuardAlert(snapshot.guardAlert ?? null);
    setBatchJob(snapshot.batchJob ?? INITIAL_BATCH_JOB);
    setScanFilter((prev) => ({
      ...prev,
      skipDownloaded: snapshot.settings.skipDownloaded,
    }));

    if (prevKey !== nextKey) {
      setSelectedIds(new Set());
      setErrorBanner(null);
    } else {
      const validIds = new Set(snapshot.items.map((item) => item.id));
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const filtered = new Set<string>();
        prev.forEach((id) => {
          if (validIds.has(id)) filtered.add(id);
        });
        return filtered;
      });
    }
  }, []);

  const refreshState = useCallback(
    async (explicitTabId?: number) => {
      const tabId = explicitTabId ?? (await getActiveTabId());
      activeTabIdRef.current = tabId;

      const stateRes = await sendRuntimeMessage<ExtensionStateSnapshot>({
        type: 'GET_STATE',
        tabId,
      });
      if (stateRes.ok && stateRes.data) {
        applySnapshot(stateRes.data);
      }

      const historyRes = await sendRuntimeMessage<PageHistorySummary[]>({
        type: 'GET_HISTORY_SUMMARIES',
      });
      if (historyRes.ok && historyRes.data) {
        setHistorySummaries(historyRes.data);
      }
    },
    [applySnapshot],
  );

  // Initial load + runtime broadcasts + active tab listeners
  useEffect(() => {
    void refreshState();

    const handleRuntimeMessage = (message: RuntimeMessage) => {
      if (!message || typeof message !== 'object') return;
      switch (message.type) {
        case 'STATE_SYNC': {
          const msgTabId = message.state.pageContext?.tabId;
          if (
            msgTabId !== undefined &&
            activeTabIdRef.current !== undefined &&
            msgTabId !== activeTabIdRef.current
          ) {
            return;
          }
          applySnapshot(message.state);
          break;
        }
        case 'ITEMS_UPDATED': {
          const currentPageKey = pageContextRef.current?.pageKey;
          if (currentPageKey && message.pageKey !== currentPageKey) {
            return;
          }
          setItems(message.items);
          const validIds = new Set(message.items.map((item) => item.id));
          setSelectedIds((prev) => {
            if (prev.size === 0) return prev;
            const next = new Set<string>();
            prev.forEach((id) => {
              if (validIds.has(id)) next.add(id);
            });
            return next;
          });
          break;
        }
        case 'SCAN_STATUS_EVENT': {
          if (
            message.status.tabId !== undefined &&
            activeTabIdRef.current !== undefined &&
            message.status.tabId !== activeTabIdRef.current
          ) {
            return;
          }
          setScanStatus(message.status);
          break;
        }
        case 'QUEUE_UPDATED': {
          setQueue(message.tasks);
          setQueuePaused(message.queuePaused);
          break;
        }
        case 'HISTORY_UPDATED': {
          setHistorySummaries(message.summaries);
          break;
        }
        case 'GUARD_ALERT_UPDATED': {
          setGuardAlert(message.guardAlert ?? null);
          break;
        }
        case 'BATCH_JOB_UPDATED': {
          setBatchJob(message.batchJob);
          break;
        }
      }
    };

    const handleTabActivated = (activeInfo: chrome.tabs.OnActivatedInfo) => {
      activeTabIdRef.current = activeInfo.tabId;
      setSelectedIds(new Set());
      void refreshState(activeInfo.tabId);
    };

    const handleTabUpdated = (
      tabId: number,
      changeInfo: chrome.tabs.OnUpdatedInfo,
    ) => {
      if (tabId !== activeTabIdRef.current) return;
      if (changeInfo.url || changeInfo.status === 'complete') {
        void refreshState(tabId);
      }
    };

    if (typeof chrome !== 'undefined') {
      chrome.runtime?.onMessage?.addListener(handleRuntimeMessage);
      chrome.tabs?.onActivated?.addListener(handleTabActivated);
      chrome.tabs?.onUpdated?.addListener(handleTabUpdated);
    }

    return () => {
      if (typeof chrome !== 'undefined') {
        chrome.runtime?.onMessage?.removeListener(handleRuntimeMessage);
        chrome.tabs?.onActivated?.removeListener(handleTabActivated);
        chrome.tabs?.onUpdated?.removeListener(handleTabUpdated);
      }
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, [applySnapshot, refreshState]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ [THEME_STORAGE_KEY]: next }).catch(() => {});
    }
  };

  const handleUpdateSettings = useCallback(async (patch: Partial<ExtensionSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (patch.skipDownloaded !== undefined) {
      setScanFilter((prev) => ({ ...prev, skipDownloaded: patch.skipDownloaded! }));
    }
    const res = await sendRuntimeMessage<ExtensionSettings>({
      type: 'UPDATE_SETTINGS',
      settings: patch,
    });
    if (res.ok) {
      if (res.data) {
        setSettings(res.data);
      }
      setSavedIndicator(true);
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setSavedIndicator(false);
      }, 1500);
    }
  }, []);

  const handleToggleLanguage = () => {
    const nextLang = settings.language === 'vi' ? 'en' : 'vi';
    void handleUpdateSettings({ language: nextLang });
  };

  const handleJumpToTab = async (url: string) => {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    const tabId = activeTabIdRef.current ?? (await getActiveTabId());
    if (tabId !== undefined) {
      await chrome.tabs.update(tabId, { url });
    } else {
      await chrome.tabs.create({ url });
    }
  };

  const handleOpenFacebook = async () => {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    await chrome.tabs.create({ url: 'https://www.facebook.com' });
  };

  const handleOpenInstagram = async () => {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    await chrome.tabs.create({ url: 'https://www.instagram.com' });
  };

  const handleOpenTikTok = async () => {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    await chrome.tabs.create({ url: 'https://www.tiktok.com' });
  };

  const resolveTabIdOrError = async (): Promise<number | null> => {
    const tabId = activeTabIdRef.current ?? (await getActiveTabId());
    if (tabId === undefined) {
      setErrorBanner(t(languageRef.current, 'errorNoActiveTab'));
      return null;
    }
    activeTabIdRef.current = tabId;
    return tabId;
  };

  const handleStartScan = async () => {
    setErrorBanner(null);
    const tabId = await resolveTabIdOrError();
    if (tabId === null) return;
    const res = await sendRuntimeMessage({
      type: 'START_SCAN',
      tabId,
      filter: scanFilter,
    });
    if (!res.ok) {
      setErrorBanner(res.error || t(settings.language, 'errorScanFailed'));
    }
  };

  const handlePauseScan = async () => {
    const tabId = await resolveTabIdOrError();
    if (tabId === null) return;
    const res = await sendRuntimeMessage({ type: 'PAUSE_SCAN', tabId });
    if (!res.ok) {
      setErrorBanner(res.error || t(settings.language, 'errorScanFailed'));
    }
  };

  const handleResumeScan = async () => {
    const tabId = await resolveTabIdOrError();
    if (tabId === null) return;
    const res = await sendRuntimeMessage({ type: 'RESUME_SCAN', tabId });
    if (!res.ok) {
      setErrorBanner(res.error || t(settings.language, 'errorScanFailed'));
    }
  };

  const handleStopScan = async () => {
    const tabId = await resolveTabIdOrError();
    if (tabId === null) return;
    const res = await sendRuntimeMessage({ type: 'STOP_SCAN', tabId });
    if (!res.ok) {
      setErrorBanner(res.error || t(settings.language, 'errorScanFailed'));
    }
  };

  const handleClearDiscovered = async () => {
    setErrorBanner(null);
    const tabId = activeTabIdRef.current ?? (await getActiveTabId());
    const res = await sendRuntimeMessage({
      type: 'CLEAR_DISCOVERED',
      tabId,
      pageKey: pageContext?.pageKey,
    });
    if (res.ok) {
      setItems([]);
      setSelectedIds(new Set());
      setScanStatus((prev) => ({
        ...prev,
        discoveredCount: 0,
        newCount: 0,
        scrollCount: 0,
        stagnantScrolls: 0,
        state: 'idle',
      }));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectMany = (ids: string[]) => {
    setSelectedIds(new Set(ids));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const executeEnqueueDownloads = async (itemsToDownload: MediaItem[]) => {
    if (itemsToDownload.length === 0) return;
    setErrorBanner(null);
    const res = await sendRuntimeMessage({
      type: 'ENQUEUE_DOWNLOADS',
      items: itemsToDownload,
      pageContext: pageContext ?? undefined,
    });
    if (res.ok) {
      setSelectedIds(new Set());
      setActiveTab('queue');
    } else {
      setErrorBanner(res.error || t(settings.language, 'errorDownloadFailed'));
    }
  };

  const handleDownloadSelected = async (itemsToDownload: MediaItem[]) => {
    if (itemsToDownload.length === 0) return;
    if (itemsToDownload.length > 10 && !batchTipSeen) {
      setPendingBatchDownload(itemsToDownload);
      return;
    }
    await executeEnqueueDownloads(itemsToDownload);
  };

  const handleConfirmBatchTipDownload = async () => {
    const itemsToDownload = pendingBatchDownload;
    setPendingBatchDownload(null);
    setBatchTipSeen(true);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ [BATCH_TIP_STORAGE_KEY]: true }).catch(() => {});
    }
    if (itemsToDownload && itemsToDownload.length > 0) {
      await executeEnqueueDownloads(itemsToDownload);
    }
  };

  const handleDismissGuardAlert = async () => {
    setGuardAlert(null);
    await sendRuntimeMessage({ type: 'DISMISS_GUARD_ALERT' });
  };

  const handleStartBatch = async (urls: string[], autoDownload: boolean) => {
    setBatchErrorBanner(null);
    const res = await sendRuntimeMessage<BatchJobState>({
      type: 'START_BATCH_URLS',
      urls,
      filter: scanFilter,
      autoDownload,
    });
    if (res.ok && res.data) {
      setBatchJob(res.data);
    } else if (!res.ok) {
      setBatchErrorBanner(res.error || t(settings.language, 'errorScanFailed'));
    }
  };

  const handlePauseBatch = async () => {
    await sendRuntimeMessage({ type: 'PAUSE_BATCH_URLS' });
  };

  const handleResumeBatch = async () => {
    await sendRuntimeMessage({ type: 'RESUME_BATCH_URLS' });
  };

  const handleStopBatch = async () => {
    await sendRuntimeMessage({ type: 'STOP_BATCH_URLS' });
  };

  const handleClearBatch = async () => {
    setBatchErrorBanner(null);
    const res = await sendRuntimeMessage<BatchJobState>({ type: 'CLEAR_BATCH_URLS' });
    if (res.ok && res.data) {
      setBatchJob(res.data);
    }
  };

  const handlePauseQueue = async () => {
    await sendRuntimeMessage({ type: 'PAUSE_QUEUE' });
  };

  const handleResumeQueue = async () => {
    await sendRuntimeMessage({ type: 'RESUME_QUEUE' });
  };

  const handleRetryFailed = async () => {
    await sendRuntimeMessage({ type: 'RETRY_FAILED_DOWNLOADS' });
  };

  const handleClearCompleted = async () => {
    await sendRuntimeMessage({ type: 'CLEAR_COMPLETED_DOWNLOADS' });
  };

  const handleCancelTask = async (taskId: string) => {
    await sendRuntimeMessage({ type: 'CANCEL_DOWNLOAD', taskId });
  };

  const handleOpenDownloadsFolder = () => {
    if (typeof chrome !== 'undefined' && chrome.downloads?.showDefaultFolder) {
      chrome.downloads.showDefaultFolder();
    }
  };

  const handleOpenChromeDownloadSettings = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url: 'chrome://settings/downloads' }).catch(() => {});
    }
  };

  const handleClearHistory = async (pageKey?: string) => {
    const res = await sendRuntimeMessage({ type: 'CLEAR_HISTORY', pageKey });
    if (res.ok) {
      const historyRes = await sendRuntimeMessage<PageHistorySummary[]>({
        type: 'GET_HISTORY_SUMMARIES',
      });
      if (historyRes.ok && historyRes.data) {
        setHistorySummaries(historyRes.data);
      }
      void refreshState();
    }
  };

  const activeQueueCount = useMemo(
    () =>
      queue.filter(
        (task) =>
          task.status === 'queued' ||
          task.status === 'downloading' ||
          task.status === 'muxing',
      ).length,
    [queue],
  );

  const isQueueRunning = useMemo(
    () =>
      queue.some(
        (task) => task.status === 'downloading' || task.status === 'muxing',
      ),
    [queue],
  );

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        language={settings.language}
        theme={theme}
        pageContext={pageContext}
        onToggleTheme={handleToggleTheme}
        onToggleLanguage={handleToggleLanguage}
        onJumpToTab={handleJumpToTab}
        onOpenFacebook={handleOpenFacebook}
        onOpenInstagram={handleOpenInstagram}
        onOpenTikTok={handleOpenTikTok}
      />

      {/* Guard Alert Banner */}
      {guardAlert && (
        <div
          role="alert"
          className="shrink-0 border-b border-amber-300 bg-amber-50 px-3 py-2.5 dark:border-amber-800/80 dark:bg-amber-950/50"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                  {t(settings.language, 'guardBannerTitle')}
                </span>
                <span
                  className={`rounded px-1.5 py-0.2 text-[9px] font-bold text-white uppercase ${
                    guardAlert.platform === 'instagram'
                      ? 'bg-gradient-to-r from-pink-500 to-amber-500'
                      : guardAlert.platform === 'tiktok'
                        ? 'bg-slate-950 ring-1 ring-cyan-400/70 shadow-[1px_1px_0_0_#f43f5e]'
                        : 'bg-blue-600'
                  }`}
                >
                  {guardAlert.platform === 'instagram'
                    ? 'IG'
                    : guardAlert.platform === 'tiktok'
                      ? 'TT'
                      : 'FB'}
                </span>
                {guardAlert.statusCode && (
                  <span className="rounded bg-amber-200/80 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                    HTTP {guardAlert.statusCode}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-amber-900 dark:text-amber-200/90">
                {t(settings.language, GUARD_REASON_KEY_MAP[guardAlert.reason])}
              </p>
              <p className="mt-0.5 text-[10px] text-amber-800/80 dark:text-amber-300/80">
                {t(settings.language, 'guardCooldownHint')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleResumeQueue()}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{t(settings.language, 'resumeQueue')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDismissGuardAlert()}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-950"
                >
                  <X className="h-3 w-3" />
                  <span>{t(settings.language, 'guardDismiss')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4-Tab Navigation Bar */}
      <nav
        aria-label="Primary"
        className="grid shrink-0 grid-cols-4 border-b border-slate-200 bg-white px-1 dark:border-slate-800 dark:bg-slate-900"
      >
        <TabButton
          active={activeTab === 'scan'}
          onClick={() => setActiveTab('scan')}
          icon={<ScanSearch className="h-3.5 w-3.5" />}
          label={uiText(settings.language, 'tabScan')}
          badge={items.length > 0 ? items.length : undefined}
        />
        <TabButton
          active={activeTab === 'batch'}
          onClick={() => setActiveTab('batch')}
          icon={<Layers className="h-3.5 w-3.5" />}
          label={uiText(settings.language, 'tabBatch')}
          badge={batchJob.entries.length > 0 ? batchJob.entries.length : undefined}
          pulse={batchJob.status === 'running'}
        />
        <TabButton
          active={activeTab === 'queue'}
          onClick={() => setActiveTab('queue')}
          icon={<Download className="h-3.5 w-3.5" />}
          label={uiText(settings.language, 'tabQueue')}
          badge={activeQueueCount > 0 ? activeQueueCount : undefined}
          pulse={isQueueRunning}
        />
        <TabButton
          active={activeTab === 'settings'}
          onClick={() => setActiveTab('settings')}
          icon={<Settings className="h-3.5 w-3.5" />}
          label={uiText(settings.language, 'tabSettings')}
        />
      </nav>

      {/* Tab Content */}
      <main className="flex min-h-0 flex-1 flex-col">
        {activeTab === 'scan' && (
          <ScanTab
            language={settings.language}
            pageContext={pageContext}
            items={items}
            downloadedIds={downloadedIds}
            scanStatus={scanStatus}
            scanFilter={scanFilter}
            selectedIds={selectedIds}
            errorBanner={errorBanner}
            onChangeScanFilter={setScanFilter}
            onToggleSkipDownloaded={(skip) => {
              setScanFilter((prev) => ({ ...prev, skipDownloaded: skip }));
              void handleUpdateSettings({ skipDownloaded: skip });
            }}
            onStartScan={() => void handleStartScan()}
            onPauseScan={() => void handlePauseScan()}
            onResumeScan={() => void handleResumeScan()}
            onStopScan={() => void handleStopScan()}
            onClearDiscovered={() => void handleClearDiscovered()}
            onToggleSelect={handleToggleSelect}
            onSelectMany={handleSelectMany}
            onDeselectAll={handleDeselectAll}
            onDownloadSelected={(list) => void handleDownloadSelected(list)}
            onDismissError={() => setErrorBanner(null)}
          />
        )}

        {activeTab === 'batch' && (
          <BatchTab
            language={settings.language}
            batchJob={batchJob}
            scanFilter={scanFilter}
            errorBanner={batchErrorBanner}
            onChangeScanFilter={setScanFilter}
            onToggleSkipDownloaded={(skip) => {
              setScanFilter((prev) => ({ ...prev, skipDownloaded: skip }));
              void handleUpdateSettings({ skipDownloaded: skip });
            }}
            onStartBatch={(urls, autoDownload) => void handleStartBatch(urls, autoDownload)}
            onPauseBatch={() => void handlePauseBatch()}
            onResumeBatch={() => void handleResumeBatch()}
            onStopBatch={() => void handleStopBatch()}
            onClearBatch={() => void handleClearBatch()}
            onDismissError={() => setBatchErrorBanner(null)}
          />
        )}

        {activeTab === 'queue' && (
          <QueueTab
            language={settings.language}
            tasks={queue}
            queuePaused={queuePaused}
            onPauseQueue={() => void handlePauseQueue()}
            onResumeQueue={() => void handleResumeQueue()}
            onRetryFailed={() => void handleRetryFailed()}
            onClearCompleted={() => void handleClearCompleted()}
            onCancelTask={(id) => void handleCancelTask(id)}
            onOpenDownloadsFolder={handleOpenDownloadsFolder}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            language={settings.language}
            settings={settings}
            pageContext={pageContext}
            historySummaries={historySummaries}
            savedIndicator={savedIndicator}
            onUpdateSettings={(patch) => void handleUpdateSettings(patch)}
            onClearHistory={(pageKey) => void handleClearHistory(pageKey)}
            onOpenChromeDownloadSettings={handleOpenChromeDownloadSettings}
          />
        )}
      </main>

      {/* Smart Batch Tip Modal (> 10 items) */}
      {pendingBatchDownload && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-tip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="batch-tip-title"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  {uiText(settings.language, 'batchTipTitle', {
                    count: pendingBatchDownload.length,
                  })}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {uiText(settings.language, 'askWhereToSaveDesc')}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleOpenChromeDownloadSettings}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{uiText(settings.language, 'openChromeDownloadSettings')}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleConfirmBatchTipDownload()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{uiText(settings.language, 'batchTipConfirmDownload')}</span>
              </button>

              <button
                type="button"
                onClick={() => setPendingBatchDownload(null)}
                className="inline-flex w-full items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {uiText(settings.language, 'cancelBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  pulse?: boolean;
}

const TabButton: React.FC<TabButtonProps> = ({
  active,
  onClick,
  icon,
  label,
  badge,
  pulse,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition ${
      active
        ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
    {badge !== undefined && (
      <span
        className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
          active
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
        }`}
      >
        {pulse && (
          <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-blue-600 dark:bg-blue-400" />
        )}
        {badge}
      </span>
    )}
  </button>
);

export default App;
