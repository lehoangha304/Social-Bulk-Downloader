import React from 'react';
import { Github } from 'lucide-react';
import {
  CHANGELOG_URL,
  GITHUB_URL,
  ISSUES_URL,
  LICENSE_URL,
  PRIVACY_URL,
  RELEASES_LATEST_URL,
  SECURITY_URL,
  VERSION,
  type SiteCopy,
} from '../data/translations';

interface FooterProps {
  copy: SiteCopy['footer'];
}

export const Footer: React.FC<FooterProps> = ({ copy }) => {
  const iconSrc = `${import.meta.env.BASE_URL}icon128.png`;

  return (
    <footer className="border-t border-slate-200/80 bg-white/60 py-14 backdrop-blur-xl dark:border-white/10 dark:bg-[#050810]/85">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand & Disclaimer */}
          <div className="lg:col-span-6">
            <div className="flex items-center gap-3">
              <img src={iconSrc} alt="Social Bulk Downloader" className="h-9 w-9 rounded-xl" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                    Social Bulk Downloader
                  </span>
                  <span className="rounded-full bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-600 dark:text-cyan-300">
                    {VERSION}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{copy.tagline}</p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {copy.disclaimerTitle}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {copy.disclaimerBody}
              </p>
            </div>
          </div>

          {/* Project Links */}
          <div className="lg:col-span-3">
            <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              {copy.linksTitle}
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  <Github className="h-3.5 w-3.5" />
                  <span>{copy.links.repo}</span>
                </a>
              </li>
              <li>
                <a
                  href={RELEASES_LATEST_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.releases}
                </a>
              </li>
              <li>
                <a
                  href={ISSUES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.issues}
                </a>
              </li>
              <li>
                <a
                  href={CHANGELOG_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.changelog}
                </a>
              </li>
            </ul>
          </div>

          {/* Docs & Policies */}
          <div className="lg:col-span-3">
            <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              {copy.docsTitle}
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>
                <a
                  href={PRIVACY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.privacy}
                </a>
              </li>
              <li>
                <a
                  href={SECURITY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.security}
                </a>
              </li>
              <li>
                <a
                  href={LICENSE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-cyan-300"
                >
                  {copy.links.license}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-200/70 pt-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {copy.copyright}
        </div>
      </div>
    </footer>
  );
};
