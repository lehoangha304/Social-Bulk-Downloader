import React, { useState } from 'react';
import { Download, Menu, Moon, Sun, X } from 'lucide-react';
import { RELEASES_LATEST_URL, VERSION, type Lang, type SiteCopy } from '../data/translations';

interface NavbarProps {
  lang: Lang;
  onToggleLang: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  copy: SiteCopy['nav'];
}

export const Navbar: React.FC<NavbarProps> = ({
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  copy,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: '#features', label: copy.features },
    { href: '#install', label: copy.install },
    { href: '#guide', label: copy.guide },
    { href: '#security', label: copy.security },
    { href: '#faq', label: copy.faq },
  ];

  const iconSrc = `${import.meta.env.BASE_URL}icon128.png`;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/75 backdrop-blur-xl transition-colors dark:border-white/10 dark:bg-[#070B14]/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <a href="#top" className="group flex items-center gap-2.5">
          <img
            src={iconSrc}
            alt="Social Bulk Downloader Logo"
            className="h-9 w-9 rounded-xl shadow-md shadow-blue-500/20 ring-1 ring-black/5 transition-transform group-hover:scale-105 dark:ring-white/15"
          />
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
              Social Bulk Downloader
            </span>
            <span className="hidden rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-600 sm:inline-flex dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-300">
              {VERSION}
            </span>
          </div>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-7 lg:flex">
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Controls & CTA */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={copy.langToggleLabel}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 px-2.5 font-mono text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/10"
          >
            <span className={lang === 'en' ? 'text-blue-600 dark:text-cyan-300' : 'opacity-50'}>EN</span>
            <span className="opacity-35">/</span>
            <span className={lang === 'vi' ? 'text-blue-600 dark:text-cyan-300' : 'opacity-50'}>VI</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-slate-300 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/10"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-slate-700" />}
          </button>

          <a
            href={RELEASES_LATEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1877F2] via-[#8B5CF6] to-[#E1306C] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110 sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{copy.downloadCta}</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 lg:hidden dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200/70 bg-white/95 px-4 py-4 backdrop-blur-xl lg:hidden dark:border-white/10 dark:bg-[#070B14]/95">
          <div className="flex flex-col gap-3">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
              >
                {item.label}
              </a>
            ))}
            <a
              href={RELEASES_LATEST_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1877F2] via-[#8B5CF6] to-[#E1306C] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              <span>{copy.downloadCta}</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
