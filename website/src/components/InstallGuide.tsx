import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Laptop,
  Terminal,
} from 'lucide-react';
import { RELEASES_LATEST_URL, type SiteCopy } from '../data/translations';

interface InstallGuideProps {
  copy: SiteCopy['install'];
}

export const InstallGuide: React.FC<InstallGuideProps> = ({ copy }) => {
  const [mode, setMode] = useState<'zip' | 'source'>('zip');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    });
  };

  return (
    <section id="install" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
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

        {/* 2-Tab Switcher */}
        <div className="mt-10 flex justify-center">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-100/90 p-1.5 dark:border-white/10 dark:bg-white/5">
            <button
              type="button"
              onClick={() => setMode('zip')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                mode === 'zip'
                  ? 'bg-white text-slate-950 shadow-md dark:bg-gradient-to-r dark:from-[#1877F2] dark:to-[#7C3AED] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>{copy.tabZip}</span>
              <span className="hidden rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 sm:inline dark:bg-white/20 dark:text-white">
                {copy.recommendedBadge}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('source')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                mode === 'source'
                  ? 'bg-white text-slate-950 shadow-md dark:bg-gradient-to-r dark:from-[#1877F2] dark:to-[#7C3AED] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Terminal className="h-4 w-4" />
              <span>{copy.tabSource}</span>
            </button>
          </div>
        </div>

        {/* Steps Panel */}
        <div className="glass-card mt-8 rounded-3xl p-6 sm:p-8">
          {mode === 'zip' ? (
            <div className="grid gap-5 md:grid-cols-2">
              {copy.zipSteps.map((item) => (
                <div
                  key={item.step}
                  className="glass-subtle flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-blue-600 dark:text-cyan-300">
                        STEP {item.step}
                      </span>
                      {item.step === '04' && (
                        <FolderOpen className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                    <h3 className="font-display mt-2 text-lg font-bold text-slate-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.desc}
                    </p>
                  </div>

                  {item.actionLabel && (
                    <div className="mt-4">
                      <a
                        href={RELEASES_LATEST_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1877F2] px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{item.actionLabel}</span>
                        <ExternalLink className="h-3 w-3 opacity-80" />
                      </a>
                    </div>
                  )}

                  {item.copyValue && (
                    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 dark:border-white/10 dark:bg-[#070B14]/70">
                      <code className="truncate font-mono text-xs font-semibold text-blue-700 dark:text-cyan-300">
                        {item.copyValue}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(`zip-${item.step}`, item.copyValue!)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
                      >
                        {copiedId === `zip-${item.step}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            <span>{copy.copiedBtn}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>{copy.copyBtn}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-4 py-2.5 text-xs font-medium text-blue-800 dark:text-blue-200">
                <Terminal className="h-4 w-4 shrink-0" />
                <span>{copy.sourceNote}</span>
              </div>

              {copy.sourceSteps.map((item) => (
                <div key={item.step} className="glass-subtle rounded-2xl p-5">
                  <span className="font-mono text-xs font-bold text-blue-600 dark:text-cyan-300">
                    STEP {item.step}
                  </span>
                  <h3 className="font-display mt-1.5 text-lg font-bold text-slate-950 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    {item.desc}
                  </p>

                  {item.copyValue && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-white/10">
                      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                        <span className="font-mono text-[11px] text-slate-400">
                          {item.copyValue.includes('\n') ? 'bash' : 'chrome-url'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(`src-${item.step}`, item.copyValue!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/20"
                        >
                          {copiedId === `src-${item.step}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>{copy.copiedBtn}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{copy.copyBtn}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-cyan-200">
                        {item.copyValue}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Critical Callout Card */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/12 via-orange-500/5 to-rose-500/10 p-6 backdrop-blur-xl sm:p-8 dark:border-amber-400/30">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{copy.callout.badge}</span>
              </div>
              <h3 className="font-display mt-3 text-xl font-bold text-slate-950 dark:text-white">
                {copy.callout.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {copy.callout.desc}
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-white/80 px-3.5 py-2 dark:bg-[#070B14]/70">
                <code className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {copy.callout.settingLabel}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy('chrome-dl-settings', copy.callout.settingLabel)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200"
                >
                  {copiedId === 'chrome-dl-settings' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>{copy.copiedBtn}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{copy.copyBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 lg:col-span-5 dark:border-white/10 dark:bg-[#070B14]/60">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Laptop className="h-4 w-4 text-blue-500 dark:text-cyan-300" />
                <span>{copy.callout.osNoteTitle}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {copy.callout.osNoteDesc}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
