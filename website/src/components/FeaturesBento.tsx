import React from 'react';
import {
  Check,
  Cpu,
  Database,
  RefreshCw,
  ShieldAlert,
  Waypoints,
} from 'lucide-react';
import type { SiteCopy } from '../data/translations';

interface FeaturesBentoProps {
  copy: SiteCopy['features'];
}

export const FeaturesBento: React.FC<FeaturesBentoProps> = ({ copy }) => {
  const techIcons: Record<string, React.ReactNode> = {
    muxer: <Cpu className="h-5 w-5 text-blue-500 dark:text-blue-400" />,
    dnr: <Waypoints className="h-5 w-5 text-cyan-500 dark:text-cyan-300" />,
    guard: <ShieldAlert className="h-5 w-5 text-amber-500 dark:text-amber-300" />,
    queue: <RefreshCw className="h-5 w-5 text-purple-500 dark:text-purple-300" />,
    sync: <Database className="h-5 w-5 text-emerald-500 dark:text-emerald-300" />,
  };

  return (
    <section id="features" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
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

        {/* Row 1: 3 Platform Bento Cards */}
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {/* Facebook Card */}
          <div className="glass-card group relative overflow-hidden rounded-3xl p-7 transition hover:-translate-y-1">
            <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#1877F2]/20 blur-3xl transition group-hover:bg-[#1877F2]/30" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1877F2] font-display text-lg font-extrabold text-white shadow-lg shadow-blue-600/30">
                  f
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    {copy.platforms.fb.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.platforms.fb.tagline}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#1877F2]/30 bg-[#1877F2]/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#1877F2] dark:text-blue-300">
                {copy.platforms.fb.badge}
              </span>
            </div>

            <ul className="mt-6 space-y-3">
              {copy.platforms.fb.items.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1877F2] dark:text-blue-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Instagram Card */}
          <div className="glass-card group relative overflow-hidden rounded-3xl p-7 transition hover:-translate-y-1">
            <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#E1306C]/20 blur-3xl transition group-hover:bg-[#E1306C]/30" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#F77737] via-[#E1306C] to-[#833AB4] font-display text-sm font-extrabold text-white shadow-lg shadow-pink-600/30">
                  IG
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    {copy.platforms.ig.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.platforms.ig.tagline}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#E1306C]/30 bg-[#E1306C]/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#E1306C] dark:text-pink-300">
                {copy.platforms.ig.badge}
              </span>
            </div>

            <ul className="mt-6 space-y-3">
              {copy.platforms.ig.items.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E1306C] dark:text-pink-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* TikTok Card */}
          <div className="glass-card group relative overflow-hidden rounded-3xl p-7 transition hover:-translate-y-1">
            <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#00F2EA]/20 blur-3xl transition group-hover:bg-[#00F2EA]/30" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 font-display text-sm font-extrabold text-white shadow-lg ring-1 ring-[#00F2EA]/50">
                  <span className="bg-gradient-to-r from-[#00F2EA] to-[#FF0050] bg-clip-text text-transparent">
                    TT
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    {copy.platforms.tt.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.platforms.tt.tagline}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                {copy.platforms.tt.badge}
              </span>
            </div>

            <ul className="mt-6 space-y-3">
              {copy.platforms.tt.items.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-[#00F2EA]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Row 2: Core Local Architecture Bento Grid */}
        <div className="mt-12">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            <span className="font-mono text-xs font-semibold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              {copy.techEyebrow}
            </span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          </div>

          <div className="grid gap-5 md:grid-cols-6">
            {copy.techCards.map((card, index) => {
              // First 2 cards span 3 cols each; last 3 cards span 2 cols each for balanced bento
              const spanClass = index < 2 ? 'md:col-span-3' : 'md:col-span-2';
              return (
                <div
                  key={card.id}
                  className={`glass-card ${spanClass} flex flex-col justify-between rounded-3xl p-6 transition hover:-translate-y-0.5`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100/90 dark:border-white/10 dark:bg-white/5">
                        {techIcons[card.id]}
                      </div>
                      <span className="rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                        {card.badge}
                      </span>
                    </div>
                    <h3 className="font-display mt-4 text-lg font-bold text-slate-950 dark:text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {card.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
