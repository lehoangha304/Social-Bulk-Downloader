import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ScanSearch, Settings } from 'lucide-react';
import { t } from '@shared/i18n';
import type {
  DownloadTask,
  ExtensionSettings,
  ExtensionStateSnapshot,
  MediaItem,
  PageContext,
  PageHistorySummary,
  RuntimeMessage,
  ScanFilter,
  ScanStatus,
} from '@shared/types';
import { createDefaultSettings } from '@shared/utils';
import { Header } from './components/Header';
import { QueueTab } from './components/QueueTab';
import { ScanTab } from './components/ScanTab';
import { SettingsTab } from './components/SettingsTab';
import { uiText } from './localI18n';
import {
  getActiveTabId,
  sendRuntimeMessage,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from './utils';

type ActiveTab = 'scan' | 'queue' | 'settings';

const INITIAL_SCAN_STATUS: ScanStatus = {
  state: 'idle',
  discoveredCount: 0,
  newCount: 0,
  scrollCount: 0,
  stagnantScrolls: 0,
  updatedAt: Date.now(),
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
  const [historySummaries, setHistorySummaries] = useState<PageHistorySummary[]>([]);

  const [scanFilter, setScanFilter] = useState<ScanFilter>({
    mediaTypes: ['photo', 'video', 'reel'],
    skipDownloaded: true,
    maxItems: 200,
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [savedIndicator, setSavedIndicator] = useState(false);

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
        .get(THEME_STORAGE_KEY)
        .then((res) => {
          if (!mounted) return;
          const stored = res?.[THEME_STORAGE_KEY];
          if (stored === 'dark' || stored === 'light') {
            setTheme(stored);
          } else {
            setTheme(prefersDark ? 'dark' : 'light');
          }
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

  const handleDownloadSelected = async (itemsToDownload: MediaItem[]) => {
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
      />

      {/* 3-Tab Navigation Bar */}
      <nav
        aria-label="Primary"
        className="grid shrink-0 grid-cols-3 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900"
      >
        <TabButton
          active={activeTab === 'scan'}
          onClick={() => setActiveTab('scan')}
          icon={<ScanSearch className="h-3.5 w-3.5" />}
          label={uiText(settings.language, 'tabScan')}
          badge={items.length > 0 ? items.length : undefined}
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
