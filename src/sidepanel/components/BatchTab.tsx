import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Pause,
  Play,
  Square,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { t, type TranslationKey } from '@shared/i18n';
import type {
  BatchJobState,
  BatchJobStatus,
  BatchUrlEntry,
  BatchUrlStatus,
  LanguageCode,
  MediaType,
  ScanFilter,
} from '@shared/types';
import { parseBatchUrlsInput } from '@shared/utils';
import { uiText } from '../localI18n';
import { inferPlatformFromUrl, truncateUrl } from '../utils';

interface BatchTabProps {
  language: LanguageCode;
  batchJob: BatchJobState;
  scanFilter: ScanFilter;
  errorBanner: string | null;
  onChangeScanFilter: (next: ScanFilter) => void;
  onToggleSkipDownloaded: (skip: boolean) => void;
  onStartBatch: (urls: string[], autoDownload: boolean) => void;
  onPauseBatch: () => void;
  onResumeBatch: () => void;
  onStopBatch: () => void;
  onClearBatch: () => void;
  onDismissError: () => void;
}

const MAX_ITEMS_OPTIONS: Array<{
  value: number | undefined;
  labelKey?: 'maxItemsUnlimited';
  labelText?: string;
}> = [
  { value: 50, labelText: '50' },
  { value: 200, labelText: '200' },
  { value: 500, labelText: '500' },
  { value: undefined, labelKey: 'maxItemsUnlimited' },
];

const URL_STATUS_META: Record<
  BatchUrlStatus,
  { key: TranslationKey; className: string }
> = {
  pending: {
    key: 'batchUrlPending',
    className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  scanning: {
    key: 'batchUrlScanning',
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  },
  completed: {
    key: 'batchUrlCompleted',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  failed: {
    key: 'batchUrlFailed',
    className: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
  },
  cancelled: {
    key: 'batchUrlCancelled',
    className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  },
};

function getJobStatusBadgeClass(status: BatchJobStatus): string {
  switch (status) {
    case 'running':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300';
    case 'paused':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300';
    case 'completed':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300';
    case 'stopped':
      return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  }
}

export const BatchTab: React.FC<BatchTabProps> = ({
  language,
  batchJob,
  scanFilter,
  errorBanner,
  onChangeScanFilter,
  onToggleSkipDownloaded,
  onStartBatch,
  onPauseBatch,
  onResumeBatch,
  onStopBatch,
  onClearBatch,
  onDismissError,
}) => {
  const [rawUrlsText, setRawUrlsText] = useState('');
  const [autoDownload, setAutoDownload] = useState<boolean>(batchJob.autoDownload ?? true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const parsedUrls = useMemo(() => parseBatchUrlsInput(rawUrlsText), [rawUrlsText]);

  const isRunning = batchJob.status === 'running';
  const isPaused = batchJob.status === 'paused';
  const isActive = isRunning || isPaused;

  const toggleMediaType = (type: MediaType) => {
    const current = scanFilter.mediaTypes;
    if (current.includes(type)) {
      if (current.length <= 1) return;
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

  const handleStartClick = () => {
    if (parsedUrls.length === 0) {
      setValidationError(t(language, 'batchEmptyUrlsError'));
      return;
    }
    setValidationError(null);
    onStartBatch(parsedUrls, autoDownload);
  };

  const handleClearClick = () => {
    setRawUrlsText('');
    setValidationError(null);
    if (batchJob.entries.length > 0) {
      onClearBatch();
    }
  };

  const jobStatusLabel = useMemo(() => {
    switch (batchJob.status) {
      case 'running': {
        const total = batchJob.entries.length;
        const current = total > 0 ? Math.min(total, Math.max(1, batchJob.currentIndex + 1)) : 0;
        return t(language, 'batchStatusRunning', { current, total });
      }
      case 'paused':
        return t(language, 'batchStatusPaused');
      case 'completed':
        return t(language, 'batchStatusCompleted');
      case 'stopped':
        return t(language, 'batchStatusStopped');
      default:
        return t(language, 'batchStatusIdle');
    }
  }, [batchJob.status, batchJob.currentIndex, batchJob.entries.length, language]);

  const activeError = validationError || errorBanner;

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-2.5 overflow-y-auto px-3 py-2.5 pb-6">
      {/* Error Banner */}
      {activeError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1 break-words">{activeError}</p>
          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              if (errorBanner) onDismissError();
            }}
            className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/60"
            aria-label={t(language, 'guardDismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* URL Input Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {t(language, 'batchTitle')}
            </h2>
          </div>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            {t(language, 'batchValidUrlsCount', { count: parsedUrls.length })}
          </span>
        </div>

        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          {t(language, 'batchDesc')}
        </p>

        <textarea
          value={rawUrlsText}
          onChange={(e) => {
            setRawUrlsText(e.target.value);
            if (validationError) setValidationError(null);
          }}
          disabled={isActive}
          rows={4}
          placeholder={t(language, 'batchInputPlaceholder')}
          className="mt-2 w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-slate-800 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />

        {/* Shared Scan Filters Summary & Controls */}
        <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              {uiText(language, 'batchFilterSummary')}
            </span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              {scanFilter.maxItems
                ? uiText(language, 'batchMaxPerUrl', { count: scanFilter.maxItems })
                : uiText(language, 'maxItemsUnlimited')}
            </span>
          </div>

          {/* Media types */}
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {(
              [
                { type: 'photo' as MediaType, icon: <ImageIcon className="h-3 w-3" />, label: uiText(language, 'typePhoto') },
                { type: 'video' as MediaType, icon: <Film className="h-3 w-3" />, label: uiText(language, 'typeVideo') },
                { type: 'reel' as MediaType, icon: <Clapperboard className="h-3 w-3" />, label: uiText(language, 'typeReel') },
                { type: 'audio' as MediaType, icon: <Music className="h-3 w-3" />, label: uiText(language, 'typeAudio') },
              ] as const
            ).map((opt) => {
              const selected = scanFilter.mediaTypes.includes(opt.type);
              return (
                <button
                  key={opt.type}
                  type="button"
                  disabled={isActive}
                  onClick={() => toggleMediaType(opt.type)}
                  className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/70 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Max items per URL */}
          <div className="grid grid-cols-4 gap-1">
            {MAX_ITEMS_OPTIONS.map((opt) => {
              const selected = (scanFilter.maxItems ?? undefined) === opt.value;
              const label = opt.labelKey
                ? uiText(language, opt.labelKey)
                : opt.labelText ?? '';
              return (
                <button
                  key={label}
                  type="button"
                  disabled={isActive}
                  onClick={() => onChangeScanFilter({ ...scanFilter, maxItems: opt.value })}
                  className={`rounded-md px-1.5 py-1 text-[10px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Toggles */}
          <div className="space-y-1">
            <label className="flex cursor-pointer items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/70">
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                {uiText(language, 'onlyNewScanLabel')}
              </span>
              <input
                type="checkbox"
                disabled={isActive}
                checked={scanFilter.skipDownloaded}
                onChange={(e) => onToggleSkipDownloaded(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 accent-blue-600"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/70">
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                {t(language, 'batchAutoDownloadLabel')}
              </span>
              <input
                type="checkbox"
                disabled={isActive}
                checked={autoDownload}
                onChange={(e) => setAutoDownload(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 accent-blue-600"
              />
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-2.5 flex items-center gap-1.5">
          {!isActive && (
            <button
              type="button"
              onClick={handleStartClick}
              disabled={rawUrlsText.trim().length === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t(language, 'batchStart')}</span>
            </button>
          )}

          {isRunning && (
            <>
              <button
                type="button"
                onClick={onPauseBatch}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-600"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>{t(language, 'batchPause')}</span>
              </button>
              <button
                type="button"
                onClick={onStopBatch}
                className="flex items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t(language, 'batchStop')}</span>
              </button>
            </>
          )}

          {isPaused && (
            <>
              <button
                type="button"
                onClick={onResumeBatch}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{t(language, 'batchResume')}</span>
              </button>
              <button
                type="button"
                onClick={onStopBatch}
                className="flex items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t(language, 'batchStop')}</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={isActive || (rawUrlsText.length === 0 && batchJob.entries.length === 0)}
            onClick={handleClearClick}
            title={t(language, 'batchClear')}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t(language, 'batchClear')}</span>
          </button>
        </div>
      </section>

      {/* Per-URL Status List */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {uiText(language, 'batchResultsHeading', { count: batchJob.entries.length })}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${getJobStatusBadgeClass(batchJob.status)}`}
          >
            {isRunning && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
            <span>{jobStatusLabel}</span>
          </span>
        </div>

        {batchJob.entries.length === 0 ? (
          <div className="mt-2.5 rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center dark:border-slate-800">
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {uiText(language, 'batchEmptyListHint')}
            </p>
          </div>
        ) : (
          <div className="mt-2.5 space-y-1.5">
            {batchJob.entries.map((entry) => (
              <BatchEntryCard key={entry.id} entry={entry} language={language} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

interface BatchEntryCardProps {
  entry: BatchUrlEntry;
  language: LanguageCode;
}

const BatchEntryCard: React.FC<BatchEntryCardProps> = ({ entry, language }) => {
  const platform = entry.platform ?? inferPlatformFromUrl(entry.url);
  const isInstagram = platform === 'instagram';
  const isTikTok = platform === 'tiktok';
  const statusMeta = URL_STATUS_META[entry.status];

  const statusLabel =
    entry.status === 'completed'
      ? t(language, statusMeta.key, { count: entry.discoveredCount })
      : t(language, statusMeta.key);

  return (
    <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-800/50">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase ${
              isInstagram
                ? 'bg-gradient-to-r from-pink-500 to-amber-500'
                : isTikTok
                  ? 'bg-slate-950 ring-1 ring-cyan-400/75 shadow-[1.5px_1.5px_0_0_#f43f5e]'
                  : 'bg-blue-600'
            }`}
          >
            {isInstagram ? 'IG' : isTikTok ? 'TT' : 'FB'}
          </span>

          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            title={entry.url}
            className="flex min-w-0 items-center gap-1 truncate font-mono text-[11px] font-medium text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-400"
          >
            <span className="truncate">{truncateUrl(entry.url)}</span>
            <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" />
          </a>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
        >
          {entry.status === 'pending' && <Clock className="h-2.5 w-2.5" />}
          {entry.status === 'scanning' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
          {entry.status === 'completed' && <CheckCircle2 className="h-2.5 w-2.5" />}
          {entry.status === 'failed' && <XCircle className="h-2.5 w-2.5" />}
          {entry.status === 'cancelled' && <Ban className="h-2.5 w-2.5" />}
          <span>{statusLabel}</span>
        </span>
      </div>

      {(entry.pageName || entry.discoveredCount > 0 || entry.enqueuedCount !== undefined) && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
          <span className="truncate">{entry.pageName || ''}</span>
          <div className="flex items-center gap-2">
            {entry.status !== 'completed' && entry.discoveredCount > 0 && (
              <span>{uiText(language, 'batchDiscoveredItems', { count: entry.discoveredCount })}</span>
            )}
            {entry.enqueuedCount !== undefined && entry.enqueuedCount > 0 && (
              <span className="text-blue-600 dark:text-blue-400">
                {uiText(language, 'batchEnqueuedItems', { count: entry.enqueuedCount })}
              </span>
            )}
          </div>
        </div>
      )}

      {entry.status === 'failed' && entry.error && (
        <p className="mt-1 break-words rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {entry.error}
        </p>
      )}
    </div>
  );
};
