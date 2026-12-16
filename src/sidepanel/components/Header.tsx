import React from 'react';
import {
  Clapperboard,
  DownloadCloud,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { t, type TranslationKey } from '@shared/i18n';
import type { FacebookTabType, LanguageCode, PageContext } from '@shared/types';
import { isSupportedPageContext } from '@shared/utils';
import { uiText } from '../localI18n';
import {
  buildFacebookTabUrl,
  buildInstagramTabUrl,
  buildTikTokProfileUrl,
  type ThemeMode,
} from '../utils';

interface HeaderProps {
  language: LanguageCode;
  theme: ThemeMode;
  pageContext: PageContext | null;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onJumpToTab: (url: string) => void;
  onOpenFacebook: () => void;
  onOpenInstagram: () => void;
  onOpenTikTok: () => void;
}

const TAB_TYPE_KEY_MAP: Record<FacebookTabType, TranslationKey> = {
  photos: 'tabTypePhotos',
  albums: 'tabTypeAlbums',
  videos: 'tabTypeVideos',
  reels: 'tabTypeReels',
  stories: 'tabTypeStories',
  posts: 'tabTypePosts',
  tagged: 'tabTypeTagged',
  reposts: 'tabTypeReposts',
  favorites: 'tabTypeFavorites',
  liked: 'tabTypeLiked',
  profile: 'tabTypeProfile',
  page: 'tabTypePage',
  group: 'tabTypeGroup',
  unknown: 'tabTypeUnknown',
};

export const Header: React.FC<HeaderProps> = ({
  language,
  theme,
  pageContext,
  onToggleTheme,
  onToggleLanguage,
  onJumpToTab,
  onOpenFacebook,
  onOpenInstagram,
  onOpenTikTok,
}) => {
  const isInstagram = Boolean(pageContext?.isInstagram || pageContext?.platform === 'instagram');
  const isTikTok = Boolean(pageContext?.isTikTok || pageContext?.platform === 'tiktok');
  const isSupported = isSupportedPageContext(pageContext);

  const photosUrl = buildFacebookTabUrl(pageContext, 'photos');
  const videosUrl = buildFacebookTabUrl(pageContext, 'videos');
  const fbReelsUrl = buildFacebookTabUrl(pageContext, 'reels');

  const igPostsUrl = buildInstagramTabUrl(pageContext, 'posts');
  const igReelsUrl = buildInstagramTabUrl(pageContext, 'reels');
  const igTaggedUrl = buildInstagramTabUrl(pageContext, 'tagged');

  const tiktokProfileUrl = buildTikTokProfileUrl(pageContext);

  const canQuickJump = Boolean(
    photosUrl || videosUrl || fbReelsUrl || igPostsUrl || igReelsUrl || igTaggedUrl || tiktokProfileUrl,
  );

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white px-3 pt-2.5 pb-2.5 dark:border-slate-800 dark:bg-slate-900">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <DownloadCloud className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {t(language, 'appTitle')}
            </h1>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {t(language, 'appSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex h-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title={t(language, 'languageLabel')}
          >
            {language.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title={theme === 'dark' ? uiText(language, 'themeLight') : uiText(language, 'themeDark')}
            aria-label={theme === 'dark' ? uiText(language, 'themeLight') : uiText(language, 'themeDark')}
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Page Context Banner */}
      <div className="mt-2.5">
        {isSupported && pageContext ? (
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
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
                <span
                  className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100"
                  title={pageContext.pageName}
                >
                  {pageContext.pageName}
                </span>
              </div>
              <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                {t(language, TAB_TYPE_KEY_MAP[pageContext.tabType] ?? 'tabTypeUnknown')}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate font-mono text-[10px]" title={pageContext.pageKey}>
                @{pageContext.pageKey}
              </span>
            </div>

            {canQuickJump && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {uiText(language, 'quickJumpLabel')}
                </span>
                {photosUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'photos'}
                    icon={<ImageIcon className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpPhotos')}
                    onClick={() => onJumpToTab(photosUrl)}
                  />
                )}
                {videosUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'videos'}
                    icon={<Film className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpVideos')}
                    onClick={() => onJumpToTab(videosUrl)}
                  />
                )}
                {fbReelsUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'reels'}
                    icon={<Clapperboard className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpReels')}
                    onClick={() => onJumpToTab(fbReelsUrl)}
                  />
                )}
                {igPostsUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'posts'}
                    icon={<ImageIcon className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpPosts')}
                    onClick={() => onJumpToTab(igPostsUrl)}
                  />
                )}
                {igReelsUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'reels'}
                    icon={<Clapperboard className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpReels')}
                    onClick={() => onJumpToTab(igReelsUrl)}
                  />
                )}
                {igTaggedUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'tagged'}
                    icon={<Film className="h-3 w-3" />}
                    label={uiText(language, 'quickJumpTagged')}
                    onClick={() => onJumpToTab(igTaggedUrl)}
                  />
                )}
                {tiktokProfileUrl && (
                  <QuickNavPill
                    active={pageContext.tabType === 'videos' && !pageContext.url.includes('/video/')}
                    icon={<User className="h-3 w-3" />}
                    label={uiText(language, 'tiktokProfileLink')}
                    onClick={() => onJumpToTab(tiktokProfileUrl)}
                  />
                )}
              </div>
            )}

            {isTikTok && (
              <p className="mt-1.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                {uiText(language, 'tiktokQuickHint')}
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-2 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="flex items-start gap-2">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  {t(language, 'notOnFacebookTitle')}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-amber-800/85 dark:text-amber-300/85">
                  {t(language, 'notOnFacebookDesc')}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenFacebook}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs transition hover:bg-blue-700"
                  >
                    <span>{uiText(language, 'openFacebookBtn')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenInstagram}
                    className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-pink-600 to-amber-500 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs transition hover:opacity-90"
                  >
                    <span>{uiText(language, 'openInstagramBtn')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTikTok}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-white ring-1 ring-cyan-400/60 shadow-[1.5px_1.5px_0_0_#f43f5e] transition hover:opacity-90"
                  >
                    <span>{uiText(language, 'openTikTokBtn')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

interface QuickNavPillProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

const QuickNavPill: React.FC<QuickNavPillProps> = ({ active, icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
      active
        ? 'bg-blue-600 text-white shadow-xs'
        : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);
