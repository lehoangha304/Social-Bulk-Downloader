import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { t, type TranslationKey } from '@shared/i18n';
import type { DownloadStatus, DownloadTask, LanguageCode } from '@shared/types';
import { uiText } from '../localI18n';
import { formatBytes } from '../utils';

interface QueueTabProps {
  language: LanguageCode;
  tasks: DownloadTask[];
  queuePaused: boolean;
  onPauseQueue: () => void;
  onResumeQueue: () => void;
  onRetryFailed: () => void;
  onClearCompleted: () => void;
  onCancelTask: (taskId: string) => void;
  onOpenDownloadsFolder: () => void;
}

const STATUS_BADGE_MAP: Record<
  DownloadStatus,
  { key: TranslationKey; className: string }
> = {
  queued: {
    key: 'statusQueued',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  downloading: {
    key: 'statusDownloading',
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  },
  muxing: {
    key: 'statusMuxing',
    className: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  },
  completed: {
    key: 'statusCompleted',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  failed: {
    key: 'statusFailed',
    className: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
  },
  cancelled: {
    key: 'statusCancelled',
    className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  },
  skipped: {
    key: 'statusSkipped',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
  },
};

export const QueueTab: React.FC<QueueTabProps> = ({
  language,
  tasks,
  queuePaused,
  onPauseQueue,
  onResumeQueue,
  onRetryFailed,
  onClearCompleted,
  onCancelTask,
  onOpenDownloadsFolder,
}) => {
  const stats = useMemo(() => {
    let queued = 0;
    let downloading = 0;
    let muxing = 0;
    let completed = 0;
    let failed = 0;
    let clearable = 0;
    let progressSum = 0;
    let progressDenom = 0;

    for (const task of tasks) {
      if (task.status === 'queued') {
        queued += 1;
        progressDenom += 1;
      } else if (task.status === 'downloading') {
        downloading += 1;
        progressDenom += 1;
        progressSum += Math.max(0, Math.min(100, task.progress));
      } else if (task.status === 'muxing') {
        muxing += 1;
        progressDenom += 1;
        progressSum += Math.max(0, Math.min(100, task.progress));
      } else if (task.status === 'completed') {
        completed += 1;
        clearable += 1;
        progressDenom += 1;
        progressSum += 100;
      } else if (task.status === 'failed') {
        failed += 1;
        progressDenom += 1;
      } else if (task.status === 'cancelled' || task.status === 'skipped') {
        clearable += 1;
      }
    }

    const overallPercent =
      progressDenom > 0 ? Math.round(progressSum / progressDenom) : 0;

    return {
      queued,
      downloading,
      muxing,
      completed,
      failed,
      clearable,
      overallPercent,
      hasPendingOrActive: queued + downloading + muxing > 0,
    };
  }, [tasks]);

  // Show active/queued/failed first or preserve insertion order (newest/active visible)
  const orderedTasks = useMemo(() => {
    const priority: Record<DownloadStatus, number> = {
      muxing: 0,
      downloading: 1,
      queued: 2,
      failed: 3,
      completed: 4,
      skipped: 5,
      cancelled: 6,
    };
    return [...tasks].sort((a, b) => {
      const diff = priority[a.status] - priority[b.status];
      if (diff !== 0) return diff;
      return b.addedAt - a.addedAt;
    });
  }, [tasks]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2.5 space-y-2.5">
      {/* Overall Progress & Summary Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {uiText(language, 'queueTotalProgress')}
          </span>
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
            {stats.overallPercent}%
          </span>
        </div>

        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${stats.overallPercent}%` }}
          />
        </div>

        {/* Status Summary Chips */}
        <div className="mt-2.5 grid grid-cols-5 gap-1 text-center">
          <SummaryPill
            label={uiText(language, 'queueStatQueued')}
            count={stats.queued}
            tone="slate"
          />
          <SummaryPill
            label={uiText(language, 'queueStatDownloading')}
            count={stats.downloading}
            tone="blue"
          />
          <SummaryPill
            label={uiText(language, 'queueStatMuxing')}
            count={stats.muxing}
            tone="violet"
          />
          <SummaryPill
            label={uiText(language, 'queueStatCompleted')}
            count={stats.completed}
            tone="emerald"
          />
          <SummaryPill
            label={uiText(language, 'queueStatFailed')}
            count={stats.failed}
            tone="red"
          />
        </div>

        {/* Action Controls */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          {queuePaused ? (
            <button
              type="button"
              onClick={onResumeQueue}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t(language, 'resumeQueue')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPauseQueue}
              disabled={!stats.hasPendingOrActive}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>{t(language, 'pauseQueue')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenDownloadsFolder}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>{uiText(language, 'openDownloadsFolder')}</span>
          </button>

          <button
            type="button"
            onClick={onRetryFailed}
            disabled={stats.failed === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>
              {t(language, 'retryFailed')}
              {stats.failed > 0 ? ` (${stats.failed})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={onClearCompleted}
            disabled={stats.clearable === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t(language, 'clearCompleted')}</span>
          </button>
        </div>
      </section>

      {/* Task List */}
      {orderedTasks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
            <Download className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {t(language, 'queueEmptyTitle')}
          </p>
          <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t(language, 'queueEmptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-2 pb-2">
          {orderedTasks.map((task) => (
            <QueueTaskCard
              key={task.id}
              task={task}
              language={language}
              onCancel={() => onCancelTask(task.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const SummaryPill: React.FC<{
  label: string;
  count: number;
  tone: 'slate' | 'blue' | 'violet' | 'emerald' | 'red';
}> = ({ label, count, tone }) => {
  const toneClasses: Record<typeof tone, string> = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  };

  return (
    <div className={`rounded-lg px-1 py-1 ${toneClasses[tone]}`}>
      <div className="text-xs font-bold leading-tight">{count}</div>
      <div className="truncate text-[9px] font-medium opacity-85">{label}</div>
    </div>
  );
};

interface QueueTaskCardProps {
  task: DownloadTask;
  language: LanguageCode;
  onCancel: () => void;
}

const QueueTaskCard: React.FC<QueueTaskCardProps> = ({ task, language, onCancel }) => {
  const isActive =
    task.status === 'queued' ||
    task.status === 'downloading' ||
    task.status === 'muxing';
  const showProgressBar =
    task.status === 'downloading' || task.status === 'muxing';

  const statusInfo = STATUS_BADGE_MAP[task.status];
  const statusLabel =
    task.status === 'muxing'
      ? uiText(language, 'muxingAudioVideoLabel')
      : t(language, statusInfo.key);

  const loadedText = formatBytes(task.bytesLoaded);
  const totalText = formatBytes(task.bytesTotal);
  const progressPct = Math.max(0, Math.min(100, Math.round(task.progress)));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start gap-2">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {task.mediaType === 'photo' ? (
            <ImageIcon className="h-3.5 w-3.5" />
          ) : task.mediaType === 'reel' ? (
            <Clapperboard className="h-3.5 w-3.5" />
          ) : task.mediaType === 'audio' ? (
            <Music className="h-3.5 w-3.5" />
          ) : (
            <Film className="h-3.5 w-3.5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className="truncate text-xs font-medium text-slate-800 dark:text-slate-100"
              title={task.filename}
            >
              {task.filename}
            </p>
            {isActive && (
              <button
                type="button"
                onClick={onCancel}
                title={t(language, 'cancelTask')}
                aria-label={t(language, 'cancelTask')}
                className="shrink-0 rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusInfo.className}`}
            >
              {task.status === 'downloading' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
              {task.status === 'muxing' && <Layers className="h-2.5 w-2.5 animate-pulse" />}
              {task.status === 'queued' && <Clock className="h-2.5 w-2.5" />}
              {task.status === 'completed' && <CheckCircle2 className="h-2.5 w-2.5" />}
              {task.status === 'failed' && <XCircle className="h-2.5 w-2.5" />}
              <span>{statusLabel}</span>
            </span>

            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {showProgressBar ? (
                <>
                  {progressPct}%
                  {loadedText && totalText ? ` · ${loadedText} / ${totalText}` : ''}
                </>
              ) : task.status === 'completed' && totalText ? (
                totalText
              ) : null}
            </span>
          </div>

          {showProgressBar && (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  task.status === 'muxing' ? 'bg-violet-600' : 'bg-blue-600'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {task.status === 'failed' && task.error && (
            <div className="mt-1.5 flex items-start gap-1.5 rounded-md bg-red-50 px-2 py-1 text-[10px] text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="break-words">{task.error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
