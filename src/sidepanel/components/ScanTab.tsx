import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Download,
  ExternalLink,
  Film,
  Filter,
  Image as ImageIcon,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { t, type TranslationKey } from '@shared/i18n';
import type {
  LanguageCode,
  MediaItem,
  MediaType,
  PageContext,
  ScanFilter,
  ScanState,
  ScanStatus,
} from '@shared/types';
import { isSupportedPageContext } from '@shared/utils';
import { uiText } from '../localI18n';
import { formatDuration } from '../utils';

interface ScanTabProps {
  language: LanguageCode;
  pageContext: PageContext | null;
  items: MediaItem[];
  downloadedIds: string[];
  scanStatus: ScanStatus;
  scanFilter: ScanFilter;
  selectedIds: Set<string>;
  errorBanner: string | null;
  onChangeScanFilter: (next: ScanFilter) => void;
  onToggleSkipDownloaded: (skip: boolean) => void;
  onStartScan: () => void;
  onPauseScan: () => void;
  onResumeScan: () => void;
  onStopScan: () => void;
  onClearDiscovered: () => void;
  onToggleSelect: (id: string) => void;
  onSelectMany: (ids: string[]) => void;
  onDeselectAll: () => void;
  onDownloadSelected: (itemsToDownload: MediaItem[]) => void;
  onDismissError: () => void;
}

type ViewTypeFilter = 'all' | MediaType;
type SortOption = 'newest' | 'discovered' | 'highest_res' | 'longest_duration';

const MIN_RESOLUTION_OPTIONS: Array<{
  value: number | undefined;
  labelKey: 'filterAny' | 'minRes720' | 'minRes1080';
}> = [
  { value: undefined, labelKey: 'filterAny' },
  { value: 720, labelKey: 'minRes720' },
  { value: 1080, labelKey: 'minRes1080' },
];

const MIN_DURATION_OPTIONS: Array<{
  value: number | undefined;
  labelKey: 'filterAny' | 'minDur5s' | 'minDur15s' | 'minDur30s';
}> = [
  { value: undefined, labelKey: 'filterAny' },
  { value: 5, labelKey: 'minDur5s' },
  { value: 15, labelKey: 'minDur15s' },
  { value: 30, labelKey: 'minDur30s' },
];

const MAX_ITEMS_OPTIONS: Array<{ value: number | undefined; labelKey?: 'maxItemsUnlimited'; labelText?: string }> = [
  { value: 50, labelText: '50' },
  { value: 200, labelText: '200' },
  { value: 500, labelText: '500' },
  { value: undefined, labelKey: 'maxItemsUnlimited' },
];

const SCAN_STATE_LABEL_MAP: Record<ScanState, TranslationKey> = {
  idle: 'scanStatusIdle',
  scanning: 'scanStatusScanning',
  paused: 'scanStatusPaused',
  completed: 'scanStatusCompleted',
  stopped: 'scanStatusStopped',
  error: 'scanStatusError',
};

export const ScanTab: React.FC<ScanTabProps> = ({
  language,
  pageContext,
  items,
  downloadedIds,
  scanStatus,
  scanFilter,
  selectedIds,
  errorBanner,
  onChangeScanFilter,
  onToggleSkipDownloaded,
  onStartScan,
  onPauseScan,
  onResumeScan,
  onStopScan,
  onClearDiscovered,
  onToggleSelect,
  onSelectMany,
  onDeselectAll,
  onDownloadSelected,
  onDismissError,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [viewType, setViewType] = useState<ViewTypeFilter>('all');
  const [hideDownloaded, setHideDownloaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const downloadedSet = useMemo(() => new Set(downloadedIds), [downloadedIds]);

  const isDownloadedItem = (item: MediaItem): boolean =>
    Boolean(item.alreadyDownloaded || downloadedSet.has(item.id));

  const counts = useMemo(() => {
    let photo = 0;
    let video = 0;
    let reel = 0;
    let audio = 0;
    let newCount = 0;
    for (const item of items) {
      if (item.type === 'photo') photo += 1;
      else if (item.type === 'video') video += 1;
      else if (item.type === 'reel') reel += 1;
      else if (item.type === 'audio') audio += 1;
      if (!isDownloadedItem(item)) newCount += 1;
    }
    return { total: items.length, photo, video, reel, audio, newCount };
  }, [items, downloadedSet]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = items.filter((item) => {
      if (viewType !== 'all' && item.type !== viewType) return false;
      if (hideDownloaded && isDownloadedItem(item)) return false;
      if (
        scanFilter.minWidth !== undefined &&
        item.width !== undefined &&
        item.width < scanFilter.minWidth
      ) {
        return false;
      }
      if (
        scanFilter.minHeight !== undefined &&
        item.height !== undefined &&
        item.height < scanFilter.minHeight
      ) {
        return false;
      }
      if (
        scanFilter.minDurationSec !== undefined &&
        (item.type === 'video' || item.type === 'reel') &&
        item.durationSec !== undefined &&
        item.durationSec < scanFilter.minDurationSec
      ) {
        return false;
      }
      if (query) {
        const matchesId = item.id.toLowerCase().includes(query);
        const matchesCaption = item.caption?.toLowerCase().includes(query) ?? false;
        const matchesAuthor = item.authorName?.toLowerCase().includes(query) ?? false;
        const matchesMusicTitle = item.musicTitle?.toLowerCase().includes(query) ?? false;
        const matchesMusicAuthor = item.musicAuthor?.toLowerCase().includes(query) ?? false;
        if (
          !matchesId &&
          !matchesCaption &&
          !matchesAuthor &&
          !matchesMusicTitle &&
          !matchesMusicAuthor
        ) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'discovered') {
      return [...matched].sort((a, b) => a.discoveredAt - b.discoveredAt);
    }
    if (sortBy === 'highest_res') {
      return [...matched].sort((a, b) => {
        const areaDiff = (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0);
        if (areaDiff !== 0) return areaDiff;
        return Math.max(b.width ?? 0, b.height ?? 0) - Math.max(a.width ?? 0, a.height ?? 0);
      });
    }
    if (sortBy === 'longest_duration') {
      return [...matched].sort((a, b) => (b.durationSec ?? -1) - (a.durationSec ?? -1));
    }
    return [...matched].sort(
      (a, b) => (b.createdAt ?? b.discoveredAt) - (a.createdAt ?? a.discoveredAt),
    );
  }, [
    items,
    viewType,
    hideDownloaded,
    searchQuery,
    downloadedSet,
    scanFilter.minWidth,
    scanFilter.minHeight,
    scanFilter.minDurationSec,
    sortBy,
  ]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  const newVisibleItems = useMemo(
    () => filteredItems.filter((item) => !isDownloadedItem(item)),
    [filteredItems, downloadedSet],
  );

  const toggleMediaType = (type: MediaType) => {
    const current = scanFilter.mediaTypes;
    if (current.includes(type)) {
      if (current.length <= 1) return; // Keep at least one type enabled
      onChangeScanFilter({
        ...scanFilter,
        mediaTypes: current.filter((item) => item !== type),
      });
    } else {
      onChangeScanFilter({
        ...scanFilter,
        mediaTypes: [...current, type],
      });
    }
  };

  const isScanning = scanStatus.state === 'scanning';
  const isPaused = scanStatus.state === 'paused';
  const canScan = isSupportedPageContext(pageContext);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5 pb-20">
        {/* Error Banner */}
        {(errorBanner || (scanStatus.state === 'error' && scanStatus.error)) && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="min-w-0 flex-1 break-words">{errorBanner || scanStatus.error}</p>
            {errorBanner && (
              <button
                type="button"
                onClick={onDismissError}
                className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/60"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Scan Filter Controls */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {uiText(language, 'scanFiltersTitle')}
              </span>
              {!filtersOpen && (
                <span className="ml-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  ({scanFilter.mediaTypes.length}/4 ·{' '}
                  {scanFilter.maxItems ?? uiText(language, 'maxItemsUnlimited')})
                </span>
              )}
            </div>
            {filtersOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {filtersOpen && (
            <div className="space-y-2.5 border-t border-slate-100 px-3 pt-2.5 pb-3 dark:border-slate-800">
              {/* Media types multi-toggle */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {uiText(language, 'mediaTypesLabel')}
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <MediaTypeToggle
                    active={scanFilter.mediaTypes.includes('photo')}
                    icon={<ImageIcon className="h-3.5 w-3.5" />}
                    label={uiText(language, 'typePhoto')}
                    onClick={() => toggleMediaType('photo')}
                  />
                  <MediaTypeToggle
                    active={scanFilter.mediaTypes.includes('video')}
                    icon={<Film className="h-3.5 w-3.5" />}
                    label={uiText(language, 'typeVideo')}
                    onClick={() => toggleMediaType('video')}
                  />
                  <MediaTypeToggle
                    active={scanFilter.mediaTypes.includes('reel')}
                    icon={<Clapperboard className="h-3.5 w-3.5" />}
                    label={uiText(language, 'typeReel')}
                    onClick={() => toggleMediaType('reel')}
                  />
                  <MediaTypeToggle
                    active={scanFilter.mediaTypes.includes('audio')}
                    icon={<Music className="h-3.5 w-3.5" />}
                    label={t(language, 'filterAudio')}
                    onClick={() => toggleMediaType('audio')}
                  />
                </div>
              </div>

              {/* Date Range */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {uiText(language, 'dateRangeLabel')}
                  </label>
                  {(scanFilter.dateFrom || scanFilter.dateTo) && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeScanFilter({
                          ...scanFilter,
                          dateFrom: undefined,
                          dateTo: undefined,
                        })
                      }
                      className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {uiText(language, 'clearDates')}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1 left-2 text-[9px] font-medium text-slate-400">
                      {uiText(language, 'dateFromLabel')}
                    </span>
                    <input
                      type="date"
                      value={scanFilter.dateFrom ?? ''}
                      max={scanFilter.dateTo || undefined}
                      onChange={(e) =>
                        onChangeScanFilter({
                          ...scanFilter,
                          dateFrom: e.target.value || undefined,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 pt-3.5 pb-1 text-[11px] text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1 left-2 text-[9px] font-medium text-slate-400">
                      {uiText(language, 'dateToLabel')}
                    </span>
                    <input
                      type="date"
                      value={scanFilter.dateTo ?? ''}
                      min={scanFilter.dateFrom || undefined}
                      onChange={(e) =>
                        onChangeScanFilter({
                          ...scanFilter,
                          dateTo: e.target.value || undefined,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 pt-3.5 pb-1 text-[11px] text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Max items */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {uiText(language, 'maxItemsLabel')}
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {MAX_ITEMS_OPTIONS.map((opt) => {
                    const active = (scanFilter.maxItems ?? undefined) === opt.value;
                    const label = opt.labelKey
                      ? uiText(language, opt.labelKey)
                      : opt.labelText ?? '';
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          onChangeScanFilter({ ...scanFilter, maxItems: opt.value })
                        }
                        className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Min Resolution */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {uiText(language, 'minResolutionLabel')}
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {MIN_RESOLUTION_OPTIONS.map((opt) => {
                    const active =
                      (scanFilter.minWidth ?? undefined) === opt.value &&
                      (scanFilter.minHeight ?? undefined) === opt.value;
                    return (
                      <button
                        key={opt.labelKey}
                        type="button"
                        onClick={() =>
                          onChangeScanFilter({
                            ...scanFilter,
                            minWidth: opt.value,
                            minHeight: opt.value,
                          })
                        }
                        className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {uiText(language, opt.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Min Duration */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {uiText(language, 'minDurationPresetLabel')}
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {MIN_DURATION_OPTIONS.map((opt) => {
                    const active = (scanFilter.minDurationSec ?? undefined) === opt.value;
                    return (
                      <button
                        key={opt.labelKey}
                        type="button"
                        onClick={() =>
                          onChangeScanFilter({
                            ...scanFilter,
                            minDurationSec: opt.value,
                          })
                        }
                        className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {uiText(language, opt.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skip downloaded toggle */}
              <label className="flex cursor-pointer items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/70">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {uiText(language, 'onlyNewScanLabel')}
                </span>
                <input
                  type="checkbox"
                  checked={scanFilter.skipDownloaded}
                  onChange={(e) => onToggleSkipDownloaded(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 accent-blue-600"
                />
              </label>
            </div>
          )}
        </section>

        {/* Scan Action Bar + Live Stats */}
        <section className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1.5">
            {!isScanning && !isPaused && (
              <button
                type="button"
                disabled={!canScan}
                onClick={onStartScan}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{t(language, 'startScan')}</span>
              </button>
            )}

            {isScanning && (
              <>
                <button
                  type="button"
                  onClick={onPauseScan}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-600"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>{t(language, 'pauseScan')}</span>
                </button>
                <button
                  type="button"
                  onClick={onStopScan}
                  className="flex items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>{t(language, 'stopScan')}</span>
                </button>
              </>
            )}

            {isPaused && (
              <>
                <button
                  type="button"
                  onClick={onResumeScan}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{t(language, 'resumeScan')}</span>
                </button>
                <button
                  type="button"
                  onClick={onStopScan}
                  className="flex items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>{t(language, 'stopScan')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={items.length === 0 || isScanning}
              onClick={onClearDiscovered}
              title={t(language, 'clearItems')}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t(language, 'clearItems')}</span>
            </button>
          </div>

          {/* Live stats */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                isScanning
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                  : isPaused
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : scanStatus.state === 'error'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isScanning && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>{t(language, SCAN_STATE_LABEL_MAP[scanStatus.state] ?? 'scanStatusIdle')}</span>
            </span>

            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span>
                {t(language, 'discoveredCount', {
                  count: Math.max(items.length, scanStatus.discoveredCount),
                })}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">
                {t(language, 'newItemsCount', { count: counts.newCount })}
              </span>
              <span>{t(language, 'scrollsCount', { count: scanStatus.scrollCount })}</span>
            </div>
          </div>
        </section>

        {/* Media Picker Controls & Grid */}
        <section className="space-y-2">
          {/* Filter chips */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: `${t(language, 'filterAll')} (${counts.total})` },
                { id: 'photo', label: `${t(language, 'filterPhotos')} (${counts.photo})` },
                { id: 'video', label: `${t(language, 'filterVideos')} (${counts.video})` },
                { id: 'reel', label: `${t(language, 'filterReels')} (${counts.reel})` },
                { id: 'audio', label: `${t(language, 'filterAudio')} (${counts.audio})` },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setViewType(chip.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  viewType === chip.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Search, Sort & Hide downloaded */}
          {items.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(language, 'searchPlaceholder')}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-7 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setHideDownloaded((prev) => !prev)}
                  className={`shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    hideDownloaded
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {t(language, 'hideDownloaded')}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <ArrowUpDown className="h-3 w-3" />
                  <span>{uiText(language, 'sortLabel')}</span>
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label={uiText(language, 'sortLabel')}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="newest">{uiText(language, 'sortNewest')}</option>
                  <option value="discovered">{uiText(language, 'sortDiscovered')}</option>
                  <option value="highest_res">{uiText(language, 'sortHighestRes')}</option>
                  <option value="longest_duration">{uiText(language, 'sortLongestDuration')}</option>
                </select>
              </div>
            </div>
          )}

          {/* Selection Bar */}
          {filteredItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-slate-100/90 px-2 py-1.5 dark:bg-slate-800/70">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectMany(filteredItems.map((i) => i.id))}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <CheckSquare className="h-3 w-3" />
                  <span>{t(language, 'selectAll')}</span>
                </button>
                <button
                  type="button"
                  onClick={onDeselectAll}
                  disabled={selectedIds.size === 0}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-white disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {t(language, 'deselectAll')}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMany(newVisibleItems.map((i) => i.id))}
                  disabled={newVisibleItems.length === 0}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-white disabled:opacity-40 dark:text-emerald-400 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{uiText(language, 'selectNewOnly')}</span>
                </button>
              </div>
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                {t(language, 'selectedCount', { count: selectedIds.size })}
              </span>
            </div>
          )}

          {/* Grid / Empty States */}
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
                <ImageIcon className="h-5 w-5" />
              </div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t(language, 'noMediaYetTitle')}
              </p>
              <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {t(language, 'noMediaYetDesc')}
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {uiText(language, 'noMediaMatchesFilter')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setViewType('all');
                  setHideDownloaded(false);
                  setSearchQuery('');
                  onChangeScanFilter({
                    ...scanFilter,
                    minWidth: undefined,
                    minHeight: undefined,
                    minDurationSec: undefined,
                  });
                }}
                className="mt-2 inline-flex items-center gap-1 rounded-md bg-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{uiText(language, 'resetViewFilters')}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 min-[460px]:grid-cols-3">
              {filteredItems.map((item) => (
                <MediaCard
                  key={`${item.type}:${item.id}`}
                  item={item}
                  language={language}
                  selected={selectedIds.has(item.id)}
                  downloaded={isDownloadedItem(item)}
                  onToggle={() => onToggleSelect(item.id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Sticky Bottom Download Bar */}
      {(selectedItems.length > 0 || newVisibleItems.length > 0) && (
        <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
          {selectedItems.length > 0 ? (
            <button
              type="button"
              onClick={() => onDownloadSelected(selectedItems)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Download className="h-4 w-4" />
              <span>{t(language, 'downloadSelected', { count: selectedItems.length })}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDownloadSelected(newVisibleItems)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-600 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/60 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950"
            >
              <Download className="h-4 w-4" />
              <span>{t(language, 'downloadAllNew', { count: newVisibleItems.length })}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface MediaTypeToggleProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

const MediaTypeToggle: React.FC<MediaTypeToggleProps> = ({ active, icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
      active
        ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/70 dark:bg-blue-950/60 dark:text-blue-300'
        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

interface MediaCardProps {
  item: MediaItem;
  language: LanguageCode;
  selected: boolean;
  downloaded: boolean;
  onToggle: () => void;
}

const MediaCard: React.FC<MediaCardProps> = ({
  item,
  language,
  selected,
  downloaded,
  onToggle,
}) => {
  const [imgError, setImgError] = useState(false);

  const previewSrc = item.thumbnailUrl || (item.type === 'photo' ? item.hdUrl || item.url : '');
  const durationLabel = formatDuration(item.durationSec);
  const needsMux = Boolean(
    item.needsMux || (item.dashVideoUrl && item.dashAudioUrl && !item.hdUrl),
  );
  const isHd = Boolean(item.hdUrl || (item.width && item.width >= 1080));
  const isSdOnly = !needsMux && !isHd && Boolean(item.sdUrl);

  const typeIcon =
    item.type === 'photo' ? (
      <ImageIcon className="h-3 w-3" />
    ) : item.type === 'reel' ? (
      <Clapperboard className="h-3 w-3" />
    ) : item.type === 'audio' ? (
      <Music className="h-3 w-3" />
    ) : (
      <Film className="h-3 w-3" />
    );

  const isAudioCard = item.type === 'audio';
  const audioLabel = item.musicTitle || item.caption || item.id.slice(0, 12);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
      className={`group relative aspect-square cursor-pointer overflow-hidden rounded-xl bg-slate-200 transition focus:outline-none dark:bg-slate-800 ${
        selected
          ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-slate-50 dark:ring-offset-slate-950'
          : 'ring-1 ring-slate-200 hover:ring-slate-400 dark:ring-slate-700 dark:hover:ring-slate-500'
      }`}
    >
      {previewSrc && !imgError ? (
        <>
          <img
            src={previewSrc}
            alt={item.musicTitle || item.caption || item.id}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
          />
          {isAudioCard && (item.musicTitle || item.musicAuthor) && (
            <div className="pointer-events-none absolute right-1.5 bottom-7 left-1.5 rounded-md bg-black/70 px-1.5 py-1 text-white backdrop-blur-xs">
              <div className="flex items-center gap-1">
                <Music className="h-2.5 w-2.5 shrink-0 text-cyan-300" />
                <span className="truncate text-[10px] font-semibold leading-tight">
                  {audioLabel}
                </span>
              </div>
              {item.musicAuthor && (
                <div className="truncate pl-3.5 text-[9px] text-slate-300">
                  {item.musicAuthor}
                </div>
              )}
            </div>
          )}
        </>
      ) : isAudioCard ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-slate-900 via-cyan-950 to-rose-950 px-2.5 text-center text-white">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 ring-1 ring-cyan-400/40">
            <Music className="h-5 w-5 text-cyan-300" />
          </div>
          <span className="line-clamp-2 max-w-full text-[10px] font-semibold leading-tight text-white">
            {audioLabel}
          </span>
          {item.musicAuthor && (
            <span className="max-w-full truncate text-[9px] text-cyan-200/80">
              {item.musicAuthor}
            </span>
          )}
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
          {item.type === 'photo' ? (
            <ImageIcon className="h-6 w-6" />
          ) : item.type === 'reel' ? (
            <Clapperboard className="h-6 w-6" />
          ) : (
            <Film className="h-6 w-6" />
          )}
          <span className="max-w-[90%] truncate px-1 text-[10px] font-mono">
            {item.id.slice(0, 12)}
          </span>
        </div>
      )}

      {/* Subtle gradient overlay for badge legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35" />

      {/* Top Left: Checkbox */}
      <div
        className={`absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-md border transition ${
          selected
            ? 'border-blue-500 bg-blue-600 text-white shadow-xs'
            : 'border-white/80 bg-black/35 text-transparent group-hover:border-white'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </div>

      {/* Top Right: HD / MUX / SD Badge */}
      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
        {needsMux ? (
          <span className="rounded bg-violet-600/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase shadow-xs">
            {t(language, 'hdMuxBadge')}
          </span>
        ) : isHd ? (
          <span className="rounded bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase shadow-xs">
            {uiText(language, 'hdBadge')}
          </span>
        ) : isSdOnly ? (
          <span className="rounded bg-slate-700/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase shadow-xs">
            {t(language, 'sdBadge')}
          </span>
        ) : null}
      </div>

      {/* Bottom Left: Type & Duration */}
      <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1">
        <span className="inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
          {typeIcon}
          {durationLabel && <span>{durationLabel}</span>}
        </span>
      </div>

      {/* Bottom Right: Downloaded badge + optional permalink */}
      <div className="absolute right-1.5 bottom-1.5 flex items-center gap-1">
        {downloaded && (
          <span className="rounded bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
            {t(language, 'alreadyDownloadedBadge')}
          </span>
        )}
        {item.permalink && (
          <a
            href={item.permalink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={uiText(language, 'viewOriginalTooltip')}
            className="flex h-5 w-5 items-center justify-center rounded bg-black/60 text-white/90 transition hover:bg-black/85 hover:text-white"
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
};
