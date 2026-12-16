import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Film,
  Gauge,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import { t } from '@shared/i18n';
import type {
  ExtensionSettings,
  LanguageCode,
  MediaItem,
  PageContext,
  PageHistorySummary,
  SpeedPreset,
  TikTokCodecPreference,
  VideoQualityMode,
} from '@shared/types';
import {
  applySpeedPreset,
  createDefaultSettings,
  formatDownloadFilename,
} from '@shared/utils';
import { uiText } from '../localI18n';
import { formatTimestamp } from '../utils';

interface SettingsTabProps {
  language: LanguageCode;
  settings: ExtensionSettings;
  pageContext: PageContext | null;
  historySummaries: PageHistorySummary[];
  savedIndicator: boolean;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onClearHistory: (pageKey?: string) => void;
  onOpenChromeDownloadSettings: () => void;
}

const TEMPLATE_TOKENS = ['{platform}', '{page}', '{type}', '{date}', '{id}', '{author}', '{ext}'] as const;

export const SettingsTab: React.FC<SettingsTabProps> = ({
  language,
  settings,
  pageContext,
  historySummaries,
  savedIndicator,
  onUpdateSettings,
  onClearHistory,
  onOpenChromeDownloadSettings,
}) => {
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmClearPageKey, setConfirmClearPageKey] = useState<string | null>(null);
  const templateInputRef = useRef<HTMLInputElement | null>(null);

  const previewFilename = useMemo(() => {
    const sampleItem: MediaItem = {
      id: '1029384756',
      type: 'video',
      pageKey: pageContext?.pageKey || 'sample_page',
      pageName: pageContext?.pageName || 'Sample Page',
      authorName: pageContext?.pageName || 'Creator',
      url: 'https://example.com/sample.mp4',
      discoveredAt: Date.now(),
      createdAt: Date.now(),
      source: 'dom',
    };
    return formatDownloadFilename(settings.filenameTemplate, sampleItem, pageContext);
  }, [settings.filenameTemplate, pageContext]);

  const handleSpeedPresetChange = (preset: SpeedPreset) => {
    const next = applySpeedPreset(settings, preset);
    onUpdateSettings({
      speedPreset: next.speedPreset,
      concurrency: next.concurrency,
      scrollDelayMs: next.scrollDelayMs,
      downloadDelayMs: next.downloadDelayMs,
    });
  };

  const handleCustomTimingChange = (
    field: 'concurrency' | 'scrollDelayMs' | 'downloadDelayMs',
    raw: number,
  ) => {
    if (!Number.isFinite(raw)) return;
    const clamped =
      field === 'concurrency'
        ? Math.max(1, Math.min(3, Math.round(raw)))
        : Math.max(0, Math.min(30000, Math.round(raw)));
    onUpdateSettings({
      speedPreset: 'custom',
      [field]: clamped,
    });
  };

  const handleInsertToken = (token: string) => {
    const input = templateInputRef.current;
    const current = settings.filenameTemplate;
    if (!input) {
      onUpdateSettings({ filenameTemplate: `${current}${token}` });
      return;
    }
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? current.length;
    const nextValue = current.slice(0, start) + token + current.slice(end);
    onUpdateSettings({ filenameTemplate: nextValue });
    requestAnimationFrame(() => {
      input.focus();
      const nextCursor = start + token.length;
      input.setSelectionRange(nextCursor, nextCursor);
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-3 overflow-y-auto px-3 py-2.5 pb-6">
      {/* Header row with Saved status + Reset */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">
            {t(language, 'settingsTitle')}
          </h2>
          {savedIndicator && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Check className="h-2.5 w-2.5" />
              <span>{t(language, 'settingsSaved')}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings(createDefaultSettings({ language: settings.language }))}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{t(language, 'resetDefaults')}</span>
        </button>
      </div>

      {/* Anti-Ban Speed Preset */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-1.5">
          <Gauge className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {t(language, 'speedPresetLabel')}
          </h3>
        </div>

        <div className="space-y-1.5">
          {(
            [
              {
                id: 'safe',
                title: t(language, 'speedSafe'),
                desc: t(language, 'speedSafeDesc'),
                icon: <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />,
              },
              {
                id: 'balanced',
                title: t(language, 'speedBalanced'),
                desc: t(language, 'speedBalancedDesc'),
                icon: <Gauge className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />,
              },
              {
                id: 'custom',
                title: t(language, 'speedCustom'),
                desc: t(language, 'speedCustomDesc'),
                icon: <Sliders className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />,
              },
            ] as const
          ).map((preset) => {
            const active = settings.speedPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSpeedPresetChange(preset.id)}
                className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500/70 dark:bg-blue-950/40'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                }`}
              >
                <span className="mt-0.5 shrink-0">{preset.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {preset.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {preset.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Numeric Timing Controls (always visible for transparency, editing switches to Custom) */}
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <NumberField
            label={`${t(language, 'concurrencyLabel')} (1-3)`}
            value={settings.concurrency}
            min={1}
            max={3}
            step={1}
            onChange={(val) => handleCustomTimingChange('concurrency', val)}
          />
          <NumberField
            label={t(language, 'maxAutoScrollsLabel')}
            value={settings.maxAutoScrolls}
            min={0}
            max={5000}
            step={10}
            onChange={(val) =>
              onUpdateSettings({ maxAutoScrolls: Math.max(0, Math.round(val)) })
            }
          />
          <NumberField
            label={t(language, 'scrollDelayLabel')}
            value={settings.scrollDelayMs}
            min={300}
            max={30000}
            step={100}
            onChange={(val) => handleCustomTimingChange('scrollDelayMs', val)}
          />
          <NumberField
            label={t(language, 'downloadDelayLabel')}
            value={settings.downloadDelayMs}
            min={0}
            max={30000}
            step={100}
            onChange={(val) => handleCustomTimingChange('downloadDelayMs', val)}
          />
        </div>
        <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
          {t(language, 'maxAutoScrollsHint')}
        </p>
      </section>

      {/* Video Quality Mode */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {t(language, 'videoQualityLabel')}
          </h3>
        </div>

        <div className="space-y-1.5">
          {(
            [
              {
                id: 'auto_hd_mux' as VideoQualityMode,
                title: uiText(language, 'autoHdMuxLabel'),
                desc: t(language, 'videoQualityAutoMuxDesc'),
              },
              {
                id: 'progressive_only' as VideoQualityMode,
                title: uiText(language, 'progressiveOnlyLabel'),
                desc: t(language, 'videoQualityProgressiveDesc'),
              },
            ] as const
          ).map((mode) => {
            const active = settings.videoQualityMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onUpdateSettings({ videoQualityMode: mode.id })}
                className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-violet-500 bg-violet-50/70 dark:border-violet-500/70 dark:bg-violet-950/40'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                }`}
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {mode.title}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {mode.desc}
                </div>
              </button>
            );
          })}
        </div>

        {/* TikTok Video Codec */}
        <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            {t(language, 'tiktokCodecLabel')}
          </div>
          <div className="space-y-1.5">
            {(
              [
                {
                  id: 'h264_first' as TikTokCodecPreference,
                  title: t(language, 'tiktokCodecH264'),
                  desc: t(language, 'tiktokCodecH264Desc'),
                },
                {
                  id: 'highest_bitrate' as TikTokCodecPreference,
                  title: t(language, 'tiktokCodecHighest'),
                  desc: t(language, 'tiktokCodecHighestDesc'),
                },
              ] as const
            ).map((codec) => {
              const active = (settings.tiktokCodecPreference ?? 'h264_first') === codec.id;
              return (
                <button
                  key={codec.id}
                  type="button"
                  onClick={() => onUpdateSettings({ tiktokCodecPreference: codec.id })}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                    active
                      ? 'border-cyan-500 bg-cyan-50/70 dark:border-cyan-500/70 dark:bg-cyan-950/30'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {codec.title}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    {codec.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Skip downloaded default toggle */}
        <label className="mt-2.5 flex cursor-pointer items-start justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div>
            <div className="text-xs font-medium text-slate-800 dark:text-slate-100">
              {t(language, 'skipDownloadedSettingLabel')}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {t(language, 'skipDownloadedSettingDesc')}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.skipDownloaded}
            onChange={(e) => onUpdateSettings({ skipDownloaded: e.target.checked })}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 accent-blue-600"
          />
        </label>
      </section>

      {/* Filename Template + Chrome Downloads Callout */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {t(language, 'filenameTemplateLabel')}
          </h3>
        </div>

        <input
          ref={templateInputRef}
          type="text"
          value={settings.filenameTemplate}
          onChange={(e) => onUpdateSettings({ filenameTemplate: e.target.value })}
          placeholder="{page}/{type}/{date}_{id}"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />

        <div className="mt-2">
          <p className="mb-1 text-[10px] text-slate-500 dark:text-slate-400">
            {uiText(language, 'clickTokenToInsert')}
          </p>
          <div className="flex flex-wrap gap-1">
            {TEMPLATE_TOKENS.map((token) => (
              <button
                key={token}
                type="button"
                onClick={() => handleInsertToken(token)}
                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
              >
                {token}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 rounded-lg bg-slate-100/90 px-2.5 py-1.5 dark:bg-slate-800/80">
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {uiText(language, 'filenamePreviewLabel')}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200" title={previewFilename}>
            Downloads/{previewFilename}
          </div>
        </div>

        {/* Unattended batch download Chrome setting callout */}
        <div className="mt-2.5 rounded-lg border border-blue-200 bg-blue-50/80 p-2.5 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-blue-900 dark:text-blue-200">
                {uiText(language, 'askWhereToSaveTitle')}
              </p>
              <p className="mt-0.5 text-[10px] leading-snug text-blue-800/90 dark:text-blue-300/90">
                {uiText(language, 'askWhereToSaveDesc')}
              </p>
              <button
                type="button"
                onClick={onOpenChromeDownloadSettings}
                className="mt-1.5 inline-flex items-center rounded bg-blue-600 px-2 py-1 text-[10px] font-medium text-white transition hover:bg-blue-700"
              >
                {uiText(language, 'openChromeDownloadSettings')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Downloaded History (Incremental Sync) */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {t(language, 'historyTitle')}
            </h3>
          </div>

          {historySummaries.length > 0 && (
            <div className="flex items-center gap-1">
              {confirmClearAll ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClearAll(false);
                    }}
                    className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-red-700"
                  >
                    {uiText(language, 'confirmClearBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                  >
                    {uiText(language, 'cancelBtn')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{t(language, 'clearAllHistory')}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {historySummaries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center dark:border-slate-800">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t(language, 'historyEmptyTitle')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t(language, 'historyEmptyDesc')}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {historySummaries.map((summary) => {
              const isConfirming = confirmClearPageKey === summary.pageKey;
              return (
                <div
                  key={summary.pageKey}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100"
                        title={summary.pageName}
                      >
                        {summary.pageName || summary.pageKey}
                      </p>
                      <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        @{summary.pageKey}
                      </p>
                    </div>

                    {isConfirming ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClearHistory(summary.pageKey);
                            setConfirmClearPageKey(null);
                          }}
                          className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        >
                          {uiText(language, 'confirmClearBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearPageKey(null)}
                          className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                        >
                          {uiText(language, 'cancelBtn')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearPageKey(summary.pageKey)}
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        {t(language, 'clearPageHistory')}
                      </button>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {uiText(language, 'photosCountLabel', { count: summary.photoCount })}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {uiText(language, 'videosCountLabel', { count: summary.videoCount })}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {uiText(language, 'reelsCountLabel', { count: summary.reelCount })}
                    </span>
                    {(summary.audioCount ?? 0) > 0 && (
                      <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                        {uiText(language, 'audioCountLabel', { count: summary.audioCount ?? 0 })}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{t(language, 'itemsCountLabel', { count: summary.totalCount })}</span>
                    <span>
                      {t(language, 'lastDownloaded')}:{' '}
                      {formatTimestamp(summary.lastDownloadedAt, language)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <label className="block">
    <span className="mb-1 block truncate text-[10px] font-medium text-slate-600 dark:text-slate-400" title={label}>
      {label}
    </span>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
    />
  </label>
);
