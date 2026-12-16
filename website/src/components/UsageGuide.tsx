import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Filter,
  FolderTree,
  Gauge,
  Layers,
  MousePointerClick,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { SiteCopy } from '../data/translations';

interface UsageGuideProps {
  copy: SiteCopy['guide'];
}

const DEFAULT_TEMPLATE = '{platform}/{page}/{type}/{date}_{id}';
const TOKENS = ['{platform}', '{page}', '{type}', '{date}', '{id}', '{author}', '{ext}'] as const;

export const UsageGuide: React.FC<UsageGuideProps> = ({ copy }) => {
  const [activeTabId, setActiveTabId] = useState<'scan' | 'quick' | 'batch' | 'settings'>('scan');
  const [template, setTemplate] = useState<string>(DEFAULT_TEMPLATE);
  const [selectedPreset, setSelectedPreset] = useState<number>(0);
  const [selectedCodec, setSelectedCodec] = useState<number>(0);

  const activeTab = useMemo(
    () => copy.tabs.find((t) => t.id === activeTabId) ?? copy.tabs[0],
    [copy.tabs, activeTabId],
  );

  const resolvedPreview = useMemo(() => {
    const replaced = template
      .replace(/\{platform\}/g, 'facebook')
      .replace(/\{page\}/g, 'nasa')
      .replace(/\{type\}/g, 'reel')
      .replace(/\{date\}/g, '2026-12-16')
      .replace(/\{id\}/g, '104928371')
      .replace(/\{author\}/g, 'NASA')
      .replace(/\{ext\}/g, 'mp4')
      .replace(/^\/+/, '');
    const clean = replaced || 'nasa_104928371';
    return clean.endsWith('.mp4') ? `Downloads/${clean}` : `Downloads/${clean}.mp4`;
  }, [template]);

  const appendToken = (token: string) => {
    setTemplate((prev) => {
      if (!prev.trim()) return token;
      const sep = prev.endsWith('/') || prev.endsWith('_') || prev.endsWith('-') ? '' : '_';
      return `${prev}${sep}${token}`;
    });
  };

  const tabIcons = {
    scan: Filter,
    quick: MousePointerClick,
    batch: Layers,
    settings: SlidersHorizontal,
  };

  return (
    <section id="guide" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-xs font-semibold tracking-widest text-blue-600 uppercase dark:text-cyan-300">
            {copy.eyebrow}
          </p>
          <h2 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {copy.title}
          </h2>
          <p className="mt-4 text-base text-slate-600 sm:text-lg dark:text-slate-300">
            {copy.subtitle}
          </p>
        </div>

        {/* Interactive 4-Tab Selector */}
        <div className="mt-10 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {copy.tabs.map((tab) => {
            const Icon = tabIcons[tab.id];
            const active = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? 'border-blue-500/40 bg-gradient-to-r from-[#1877F2]/15 via-[#8B5CF6]/15 to-[#E1306C]/15 text-slate-950 shadow-sm dark:border-cyan-400/40 dark:text-white'
                    : 'border-slate-200/80 bg-white/70 text-slate-600 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Guide Card */}
        <div className="glass-card mt-6 rounded-3xl p-6 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Description */}
            <div className="lg:col-span-5">
              <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                {activeTab.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                {activeTab.desc}
              </p>

              <ul className="mt-6 space-y-3">
                {activeTab.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Interactive Visual */}
            <div className="lg:col-span-7">
              {activeTabId === 'scan' && (
                <div className="glass-subtle space-y-3 rounded-2xl p-5">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-[#070B14]/70 dark:text-slate-200">
                      {copy.scanDemo.dateRange}
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-[#070B14]/70 dark:text-slate-200">
                      {copy.scanDemo.minRes}
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-[#070B14]/70 dark:text-slate-200">
                      {copy.scanDemo.minDur}
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-[#070B14]/70 dark:text-slate-200">
                      {copy.scanDemo.sortBy}
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <span>✓ {copy.scanDemo.onlyNew}</span>
                    <span className="font-mono text-[11px]">{copy.scanDemo.matchedItems}</span>
                  </div>
                </div>
              )}

              {activeTabId === 'quick' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {/* FB Quick Pill Demo */}
                  <div className="glass-subtle flex flex-col justify-between rounded-2xl p-4">
                    <div className="text-xs font-bold text-[#1877F2] dark:text-blue-400">
                      {copy.quickDemo.fbPost}
                    </div>
                    <div className="my-4 flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-[#1877F2]/20 to-indigo-500/10">
                      <Sparkles className="h-6 w-6 text-[#1877F2] dark:text-blue-300" />
                    </div>
                    <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1877F2] px-3 py-1.5 text-xs font-semibold text-white shadow-md">
                      <Download className="h-3.5 w-3.5" />
                      <span>{copy.quickDemo.btnDownload}</span>
                    </div>
                  </div>

                  {/* IG Carousel Demo */}
                  <div className="glass-subtle flex flex-col justify-between rounded-2xl p-4">
                    <div className="text-xs font-bold text-[#E1306C] dark:text-pink-400">
                      {copy.quickDemo.igCarousel}
                    </div>
                    <div className="my-4 flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-[#E1306C]/20 to-amber-500/10">
                      <Layers className="h-6 w-6 text-[#E1306C] dark:text-pink-300" />
                    </div>
                    <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E1306C] to-[#F77737] px-3 py-1.5 text-xs font-semibold text-white shadow-md">
                      <Download className="h-3.5 w-3.5" />
                      <span>{copy.quickDemo.btnAllSlides}</span>
                    </div>
                  </div>

                  {/* TikTok Audio Demo */}
                  <div className="glass-subtle flex flex-col justify-between rounded-2xl p-4">
                    <div className="text-xs font-bold text-cyan-600 dark:text-[#00F2EA]">
                      {copy.quickDemo.ttPost}
                    </div>
                    <div className="my-4 flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-[#00F2EA]/20 to-[#FF0050]/15">
                      <Music className="h-6 w-6 text-cyan-600 dark:text-[#00F2EA]" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-950">
                        <Download className="h-3 w-3" />
                        <span>{copy.quickDemo.btnAllSlides}</span>
                      </div>
                      <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#00F2EA] to-[#FF0050] px-3 py-1 text-[11px] font-bold text-slate-950">
                        <Music className="h-3 w-3" />
                        <span>{copy.quickDemo.btnAudioMp3}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTabId === 'batch' && (
                <div className="glass-subtle space-y-3 rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {copy.batchDemo.queueLabel}
                    </span>
                    <span className="font-mono text-[11px] text-blue-600 dark:text-cyan-300">
                      FB + IG + TT
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {copy.batchDemo.entries.map((entry, idx) => (
                      <div
                        key={entry.url}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 dark:border-white/10 dark:bg-[#070B14]/70"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <span className="font-mono text-[11px] font-bold text-slate-400">
                            0{idx + 1}
                          </span>
                          <code className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                            {entry.url}
                          </code>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.count}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              idx === 0
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : idx === 1
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-cyan-300'
                                  : 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {entry.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.batchDemo.tip}
                  </p>
                </div>
              )}

              {activeTabId === 'settings' && (
                <div className="space-y-4">
                  {/* Live Naming Template Playground */}
                  <div className="glass-subtle rounded-2xl p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <FolderTree className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                        <span>{copy.settingsDemo.templateTitle}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTemplate(DEFAULT_TEMPLATE)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-300/70 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{copy.settingsDemo.resetBtn}</span>
                      </button>
                    </div>

                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.settingsDemo.templateHint}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {TOKENS.map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => appendToken(tok)}
                          className="rounded-lg border border-blue-500/25 bg-blue-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-blue-700 transition hover:bg-blue-500/20 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-200"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={template}
                      onChange={(e) => setTemplate(e.target.value)}
                      aria-label={copy.settingsDemo.templateTitle}
                      className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/15 dark:bg-[#070B14] dark:text-white dark:focus:border-cyan-400"
                    />

                    <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5">
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {copy.settingsDemo.previewLabel}
                      </div>
                      <code className="mt-0.5 block break-all font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {resolvedPreview}
                      </code>
                    </div>
                  </div>

                  {/* Speed Presets + TikTok Codec */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="glass-subtle rounded-2xl p-4">
                      <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                        <Gauge className="h-4 w-4 text-blue-500 dark:text-cyan-300" />
                        <span>{copy.settingsDemo.presetsTitle}</span>
                      </div>
                      <div className="space-y-2">
                        {copy.settingsDemo.presets.map((p, idx) => (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => setSelectedPreset(idx)}
                            className={`w-full rounded-xl border p-2.5 text-left transition ${
                              selectedPreset === idx
                                ? 'border-blue-500/50 bg-blue-500/10 dark:border-cyan-400/50 dark:bg-cyan-400/10'
                                : 'border-slate-200/80 bg-white/70 dark:border-white/10 dark:bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                              <span>{p.name}</span>
                              <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-300">
                                {p.concurrency} • {p.scroll}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                              {p.note}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="glass-subtle rounded-2xl p-4">
                      <div className="mb-2.5 text-xs font-bold text-slate-900 dark:text-white">
                        {copy.settingsDemo.codecTitle}
                      </div>
                      <div className="space-y-2">
                        {copy.settingsDemo.codecOptions.map((opt, idx) => (
                          <button
                            key={opt.name}
                            type="button"
                            onClick={() => setSelectedCodec(idx)}
                            className={`w-full rounded-xl border p-3 text-left transition ${
                              selectedCodec === idx
                                ? 'border-pink-500/50 bg-pink-500/10 dark:border-cyan-400/50 dark:bg-cyan-400/10'
                                : 'border-slate-200/80 bg-white/70 dark:border-white/10 dark:bg-white/[0.03]'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {opt.name}
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                              {opt.desc}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
