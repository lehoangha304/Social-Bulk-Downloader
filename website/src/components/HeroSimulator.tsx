import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Film,
  FolderCog,
  Github,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Music,
  Pause,
  Play,
  ScanSearch,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { GITHUB_URL, RELEASES_LATEST_URL, VERSION, type SiteCopy } from '../data/translations';

interface HeroSimulatorProps {
  heroCopy: SiteCopy['hero'];
  simCopy: SiteCopy['simulator'];
}

type SimTab = 'scan' | 'batch' | 'queue' | 'settings';
type SimPlatform = 'fb' | 'ig' | 'tt';
type SimFilter = 'all' | 'photo' | 'video' | 'reel' | 'audio';
type ItemSimState = 'ready' | 'queued' | 'muxing' | 'downloading' | 'done';

interface SimMediaCard {
  id: string;
  platform: SimPlatform;
  type: Exclude<SimFilter, 'all'>;
  titleKey: keyof SiteCopy['simulator']['cards'];
  meta: string;
  needsMux?: boolean;
  accent: string;
}

const SIM_MEDIA_CARDS: SimMediaCard[] = [
  {
    id: 'fb-1',
    platform: 'fb',
    type: 'photo',
    titleKey: 'fbPhoto',
    meta: '3840×2160 • JPG',
    accent: 'from-blue-500/25 to-sky-400/15',
  },
  {
    id: 'fb-2',
    platform: 'fb',
    type: 'reel',
    titleKey: 'fbReel',
    meta: '1080×1920 • DASH HD',
    needsMux: true,
    accent: 'from-indigo-500/25 to-blue-500/15',
  },
  {
    id: 'fb-3',
    platform: 'fb',
    type: 'photo',
    titleKey: 'fbAlbum',
    meta: 'Album • 24 Items',
    accent: 'from-sky-500/25 to-cyan-400/15',
  },
  {
    id: 'ig-1',
    platform: 'ig',
    type: 'photo',
    titleKey: 'igCarousel',
    meta: 'All Slides • 6 JPG',
    accent: 'from-pink-500/25 to-amber-500/15',
  },
  {
    id: 'ig-2',
    platform: 'ig',
    type: 'reel',
    titleKey: 'igReel',
    meta: '1080×1920 • MP4',
    needsMux: true,
    accent: 'from-rose-500/25 to-purple-500/15',
  },
  {
    id: 'ig-3',
    platform: 'ig',
    type: 'video',
    titleKey: 'igStory',
    meta: 'Story • 0:15',
    accent: 'from-amber-500/25 to-pink-500/15',
  },
  {
    id: 'tt-1',
    platform: 'tt',
    type: 'video',
    titleKey: 'ttVideo',
    meta: '1080×1920 • H.264',
    accent: 'from-cyan-400/25 to-rose-500/20',
  },
  {
    id: 'tt-2',
    platform: 'tt',
    type: 'photo',
    titleKey: 'ttSlides',
    meta: 'All Slides • 8 PNG',
    accent: 'from-teal-400/25 to-cyan-500/15',
  },
  {
    id: 'tt-3',
    platform: 'tt',
    type: 'audio',
    titleKey: 'ttAudio',
    meta: '320kbps • MP3',
    accent: 'from-rose-500/25 to-fuchsia-500/15',
  },
];

export const HeroSimulator: React.FC<HeroSimulatorProps> = ({ heroCopy, simCopy }) => {
  const [activeTab, setActiveTab] = useState<SimTab>('scan');
  const [platform, setPlatform] = useState<SimPlatform>('fb');
  const [filter, setFilter] = useState<SimFilter>('all');
  const [itemStates, setItemStates] = useState<Record<string, { state: ItemSimState; progress: number }>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [queuePaused, setQueuePaused] = useState(false);
  const [speedPreset, setSpeedPreset] = useState<'safe' | 'balanced' | 'custom'>('safe');
  const [codec, setCodec] = useState<'h264' | 'hevc'>('h264');
  const [skipDownloaded, setSkipDownloaded] = useState(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const visibleCards = useMemo(() => {
    return SIM_MEDIA_CARDS.filter((c) => {
      if (c.platform !== platform) return false;
      if (filter !== 'all' && c.type !== filter) return false;
      return true;
    });
  }, [platform, filter]);

  const queueItems = useMemo(() => {
    return SIM_MEDIA_CARDS.filter((c) => itemStates[c.id] !== undefined);
  }, [itemStates]);

  const triggerDownloadSim = (card: SimMediaCard) => {
    const current = itemStates[card.id]?.state;
    if (current === 'queued' || current === 'muxing' || current === 'downloading') return;

    setItemStates((prev) => ({
      ...prev,
      [card.id]: { state: 'queued', progress: 15 },
    }));

    const t1 = window.setTimeout(() => {
      setItemStates((prev) => ({
        ...prev,
        [card.id]: {
          state: card.needsMux ? 'muxing' : 'downloading',
          progress: 58,
        },
      }));
    }, 320);

    const t2 = window.setTimeout(() => {
      setItemStates((prev) => ({
        ...prev,
        [card.id]: { state: 'downloading', progress: 88 },
      }));
    }, 850);

    const t3 = window.setTimeout(() => {
      setItemStates((prev) => ({
        ...prev,
        [card.id]: { state: 'done', progress: 100 },
      }));
    }, 1350);

    timersRef.current.push(t1, t2, t3);
  };

  const handleQueueAllVisible = () => {
    visibleCards.forEach((card, idx) => {
      const t = window.setTimeout(() => triggerDownloadSim(card), idx * 180);
      timersRef.current.push(t);
    });
  };

  const handleScanPulse = () => {
    setIsScanning(true);
    const t = window.setTimeout(() => setIsScanning(false), 1100);
    timersRef.current.push(t);
  };

  const iconSrc = `${import.meta.env.BASE_URL}icon128.png`;
  const activePlatformMeta = simCopy.platforms[platform];

  const getStatusLabel = (state: ItemSimState) => {
    switch (state) {
      case 'queued':
        return simCopy.status.queued;
      case 'muxing':
        return simCopy.status.muxing;
      case 'downloading':
        return simCopy.status.downloading;
      case 'done':
        return simCopy.status.done;
      default:
        return simCopy.status.ready;
    }
  };

  const renderTypeIcon = (type: Exclude<SimFilter, 'all'>) => {
    switch (type) {
      case 'photo':
        return <ImageIcon className="h-3.5 w-3.5" />;
      case 'audio':
        return <Music className="h-3.5 w-3.5" />;
      default:
        return <Film className="h-3.5 w-3.5" />;
    }
  };

  return (
    <section id="top" className="relative overflow-hidden pt-12 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
      {/* Radial ambient glows */}
      <div className="pointer-events-none absolute -top-28 left-1/4 h-96 w-96 rounded-full bg-[#1877F2]/20 blur-[130px] dark:bg-[#1877F2]/25" />
      <div className="pointer-events-none absolute top-16 right-1/6 h-80 w-80 rounded-full bg-[#E1306C]/15 blur-[130px] dark:bg-[#E1306C]/22" />
      <div className="pointer-events-none absolute -bottom-16 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#00F2EA]/15 blur-[120px] dark:bg-[#00F2EA]/15" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left Column: Copy & CTAs */}
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-700 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{heroCopy.eyebrow}</span>
          </div>

          <h1 className="font-display mt-6 text-4xl leading-[1.08] font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.4rem] dark:text-white">
            {heroCopy.titleLine1}{' '}
            <span className="bg-gradient-to-r from-[#1877F2] via-[#E1306C] to-[#00F2EA] bg-clip-text text-transparent">
              {heroCopy.titleHighlight}
            </span>{' '}
            {heroCopy.titleLine2}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
            {heroCopy.subtitle}
          </p>

          {/* Trust Pills */}
          <div className="mt-6 flex flex-wrap gap-2.5">
            {heroCopy.trustPills.map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 shadow-xs backdrop-blur-md dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                {pill}
              </span>
            ))}
          </div>

          {/* Primary / Secondary CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <a
              href={RELEASES_LATEST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#1877F2] via-[#7C3AED] to-[#E1306C] px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/25 transition hover:-translate-y-0.5 hover:brightness-110"
            >
              <Download className="h-4 w-4" />
              <span>{heroCopy.primaryCta}</span>
            </a>

            <a
              href="#install"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white/90 px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              <span>{heroCopy.secondaryCta}</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold text-slate-600 transition hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
            >
              <Github className="h-4 w-4" />
              <span>{heroCopy.githubCta}</span>
            </a>
          </div>
        </div>

        {/* Right Column: Interactive Chrome Side Panel Simulator */}
        <div className="lg:col-span-5">
          <div className="mx-auto max-w-[430px]">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                {heroCopy.simBadge}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{heroCopy.simHint}</span>
            </div>

            <div className="glass-card overflow-hidden rounded-3xl p-3.5 sm:p-4">
              {/* Mock Chrome Side Panel Header */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-100/90 px-3 py-2.5 dark:border-white/10 dark:bg-[#0B1221]/90">
                <div className="flex items-center gap-2">
                  <img src={iconSrc} alt="" className="h-7 w-7 rounded-lg" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Social Bulk Downloader
                      </span>
                      <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-300">
                        {VERSION}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {simCopy.headerSubtitle}
                    </p>
                  </div>
                </div>

                {/* Platform Switcher */}
                <div className="flex rounded-xl border border-slate-200 bg-white/80 p-0.5 dark:border-white/10 dark:bg-white/5">
                  {(['fb', 'ig', 'tt'] as SimPlatform[]).map((p) => {
                    const active = platform === p;
                    const activeColors: Record<SimPlatform, string> = {
                      fb: 'bg-[#1877F2] text-white shadow-sm',
                      ig: 'bg-gradient-to-r from-[#E1306C] to-[#F77737] text-white shadow-sm',
                      tt: 'bg-gradient-to-r from-[#00F2EA] to-[#FF0050] text-slate-950 font-bold shadow-sm',
                    };
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setPlatform(p);
                          setFilter('all');
                        }}
                        className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition ${
                          active
                            ? activeColors[p]
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {simCopy.platforms[p].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Page Context Bar */}
              <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/90 px-3 py-1.5 text-[11px] dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-2 truncate">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                  <span className="truncate font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {activePlatformMeta.context}
                  </span>
                </div>
                <span className="shrink-0 rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  {activePlatformMeta.pageType}
                </span>
              </div>

              {/* Side Panel Tabs */}
              <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/10 dark:bg-[#0B1221]/80">
                {(
                  [
                    { id: 'scan', label: simCopy.tabs.scan, icon: ScanSearch },
                    { id: 'batch', label: simCopy.tabs.batch, icon: Layers },
                    { id: 'queue', label: simCopy.tabs.queue, icon: ListChecks },
                    { id: 'settings', label: simCopy.tabs.settings, icon: Settings },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`relative flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                        isActive
                          ? 'bg-white text-slate-950 shadow-sm dark:bg-white/12 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                      {id === 'queue' && queueItems.length > 0 && (
                        <span className="ml-0.5 rounded-full bg-blue-600 px-1.5 text-[9px] font-bold text-white dark:bg-cyan-400 dark:text-slate-950">
                          {queueItems.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Area */}
              <div className="mt-3 min-h-[300px] rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-white/10 dark:bg-[#0B1221]/70">
                {activeTab === 'scan' && (
                  <div>
                    {/* Filter Pills */}
                    <div className="flex flex-wrap gap-1">
                      {(['all', 'photo', 'video', 'reel', 'audio'] as SimFilter[]).map((f) => {
                        if (f === 'audio' && platform !== 'tt') return null;
                        const active = filter === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFilter(f)}
                            className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                              active
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                            }`}
                          >
                            {simCopy.filters[f]}
                          </button>
                        );
                      })}
                    </div>

                    {/* Scan + Queue All Actions */}
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleScanPulse}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1877F2] px-3 py-2 text-[11px] font-semibold text-white transition hover:brightness-110"
                      >
                        <ScanSearch className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                        <span>{simCopy.scanBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleQueueAllVisible}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-800 transition hover:bg-slate-200 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{simCopy.downloadAllBtn}</span>
                      </button>
                    </div>

                    {/* Clickable Media Cards */}
                    <div className="mt-3 space-y-2">
                      {visibleCards.map((card) => {
                        const sim = itemStates[card.id] ?? { state: 'ready' as ItemSimState, progress: 0 };
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => triggerDownloadSim(card)}
                            className="group w-full rounded-xl border border-slate-200/80 bg-slate-50/90 p-2.5 text-left transition hover:border-blue-400/60 hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-cyan-400/50 dark:hover:bg-white/[0.08]"
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${card.accent} text-slate-900 dark:text-white`}
                                >
                                  {renderTypeIcon(card.type)}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                    {simCopy.cards[card.titleKey]}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                                    <span className="font-mono">{card.meta}</span>
                                  </div>
                                </div>
                              </div>

                              <span
                                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                                  sim.state === 'done'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                    : sim.state === 'muxing'
                                      ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                                      : sim.state === 'downloading' || sim.state === 'queued'
                                        ? 'bg-blue-500/15 text-blue-600 dark:text-cyan-300'
                                        : 'bg-slate-200/80 text-slate-700 group-hover:bg-blue-600 group-hover:text-white dark:bg-white/10 dark:text-slate-200 dark:group-hover:bg-cyan-400 dark:group-hover:text-slate-950'
                                }`}
                              >
                                {sim.state === 'done' && (
                                  <CheckCircle2 className="mr-1 inline h-3 w-3" />
                                )}
                                {getStatusLabel(sim.state)}
                              </span>
                            </div>

                            {sim.state !== 'ready' && (
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    sim.state === 'done'
                                      ? 'bg-emerald-500'
                                      : sim.state === 'muxing'
                                        ? 'bg-purple-500'
                                        : 'bg-gradient-to-r from-[#1877F2] to-[#00F2EA]'
                                  }`}
                                  style={{ width: `${sim.progress}%` }}
                                />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === 'batch' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {simCopy.batchSection.title}
                      </span>
                      <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-cyan-300">
                        {simCopy.batchSection.startBatch}
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200/70 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                      ✓ {simCopy.batchSection.autoDownload}
                    </div>
                    <div className="space-y-2">
                      {[
                        { url: 'facebook.com/nasa/photos', status: simCopy.batchSection.completed, color: 'text-emerald-500', pct: 100 },
                        { url: 'instagram.com/natgeo', status: simCopy.batchSection.scanning, color: 'text-blue-500 dark:text-cyan-300', pct: 64 },
                        { url: 'tiktok.com/@motion.lab', status: simCopy.batchSection.pending, color: 'text-slate-400', pct: 0 },
                      ].map((row) => (
                        <div
                          key={row.url}
                          className="rounded-xl border border-slate-200/70 bg-slate-50/90 p-2.5 dark:border-white/10 dark:bg-white/[0.04]"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-mono font-medium text-slate-800 dark:text-slate-200">
                              {row.url}
                            </span>
                            <span className={`shrink-0 font-semibold ${row.color}`}>{row.status}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#1877F2] to-[#E1306C]"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'queue' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {simCopy.queueSection.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQueuePaused((p) => !p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200"
                        >
                          {queuePaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                          {queuePaused ? simCopy.queueSection.resumeQueue : simCopy.queueSection.pauseQueue}
                        </button>
                        {queueItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setItemStates({})}
                            className="rounded-lg bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300"
                          >
                            {simCopy.queueSection.clearDone}
                          </button>
                        )}
                      </div>
                    </div>

                    {queueItems.length === 0 ? (
                      <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                        <ListChecks className="mb-2 h-6 w-6 opacity-50" />
                        <p>{simCopy.queueSection.empty}</p>
                      </div>
                    ) : (
                      <div className="max-h-[225px] space-y-2 overflow-y-auto pr-1">
                        {queueItems.map((card) => {
                          const sim = itemStates[card.id];
                          return (
                            <div
                              key={card.id}
                              className="rounded-xl border border-slate-200/70 bg-slate-50/90 p-2.5 dark:border-white/10 dark:bg-white/[0.04]"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="truncate font-semibold text-slate-900 dark:text-white">
                                  {simCopy.cards[card.titleKey]}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-300">
                                  {getStatusLabel(sim.state)}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all"
                                  style={{ width: `${sim.progress}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'settings' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        {simCopy.settingsSection.speedLabel}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['safe', 'balanced', 'custom'] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSpeedPreset(preset)}
                            className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                              speedPreset === preset
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'
                            }`}
                          >
                            {simCopy.settingsSection[preset]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        {simCopy.settingsSection.codecLabel}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCodec('h264')}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                            codec === 'h264'
                              ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-slate-950'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'
                          }`}
                        >
                          {simCopy.settingsSection.h264}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCodec('hevc')}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                            codec === 'hevc'
                              ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-slate-950'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'
                          }`}
                        >
                          {simCopy.settingsSection.hevc}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <FolderCog className="h-3.5 w-3.5" />
                        <span>{simCopy.settingsSection.templateLabel}</span>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-2 font-mono text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-cyan-200">
                        {'{platform}/{page}/{type}/{date}_{id}'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSkipDownloaded((s) => !s)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                    >
                      <span>{simCopy.settingsSection.skipDownloaded}</span>
                      <span
                        className={`h-4 w-7 rounded-full p-0.5 transition ${
                          skipDownloaded ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      >
                        <span
                          className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                            skipDownloaded ? 'translate-x-3' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
