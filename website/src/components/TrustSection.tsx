import React from 'react';
import {
  ExternalLink,
  EyeOff,
  FileText,
  Globe,
  Lock,
  ServerOff,
  ShieldCheck,
} from 'lucide-react';
import {
  CHANGELOG_URL,
  LICENSE_URL,
  PRIVACY_URL,
  SECURITY_URL,
  type SiteCopy,
} from '../data/translations';

interface TrustSectionProps {
  copy: SiteCopy['trust'];
}

export const TrustSection: React.FC<TrustSectionProps> = ({ copy }) => {
  const guaranteeIcons = [ServerOff, EyeOff, Lock];

  const docHrefs: Record<'privacy' | 'security' | 'license' | 'changelog', string> = {
    privacy: PRIVACY_URL,
    security: SECURITY_URL,
    license: LICENSE_URL,
    changelog: CHANGELOG_URL,
  };

  return (
    <section id="security" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-xs font-semibold tracking-widest text-emerald-600 uppercase dark:text-emerald-300">
            {copy.eyebrow}
          </p>
          <h2 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {copy.title}
          </h2>
          <p className="mt-4 text-base text-slate-600 sm:text-lg dark:text-slate-300">
            {copy.subtitle}
          </p>
        </div>

        {/* 3 Guarantee Cards */}
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {copy.guarantees.map((item, idx) => {
            const Icon = guaranteeIcons[idx] ?? ShieldCheck;
            return (
              <div key={item.title} className="glass-card rounded-3xl p-6">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {item.pill}
                  </span>
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-slate-950 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        {/* Manifest Permissions Table */}
        <div className="glass-card mt-10 overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                {copy.permTableTitle}
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {copy.permTableSubtitle}
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              6 / 6 Minimal Permissions
            </span>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs tracking-wider text-slate-500 uppercase dark:border-white/10 dark:text-slate-400">
                  <th className="py-3 pr-4 font-semibold">{copy.permHeaders.permission}</th>
                  <th className="py-3 pr-4 font-semibold">{copy.permHeaders.purpose}</th>
                  <th className="py-3 font-semibold">{copy.permHeaders.scope}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                {copy.permissions.map((perm) => (
                  <tr key={perm.name} className="align-top">
                    <td className="py-3.5 pr-4">
                      <code className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-blue-700 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                        {perm.name}
                      </code>
                    </td>
                    <td className="py-3.5 pr-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {perm.purpose}
                    </td>
                    <td className="py-3.5 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 dark:bg-white/5 dark:text-slate-300">
                        {perm.scope}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Host Permissions */}
          <div className="mt-8 border-t border-slate-200/80 pt-7 dark:border-white/10">
            <div className="mb-4 flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <h4 className="font-display text-base font-bold text-slate-950 dark:text-white">
                {copy.hostTableTitle}
              </h4>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {copy.hostGroups.map((group) => (
                <div key={group.platform} className="glass-subtle rounded-2xl p-4">
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    {group.platform}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {group.domains.map((domain) => (
                      <code
                        key={domain}
                        className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200 dark:bg-[#070B14] dark:text-cyan-200 dark:ring-white/10"
                      >
                        {domain}
                      </code>
                    ))}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {group.purpose}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Audit Document Links */}
        <div className="mt-10">
          <h3 className="font-display mb-4 text-center text-base font-bold text-slate-800 dark:text-slate-200">
            {copy.docsTitle}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {copy.docs.map((doc) => (
              <a
                key={doc.file}
                href={docHrefs[doc.hrefKey]}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-card group flex flex-col justify-between rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-blue-500/40 dark:hover:border-cyan-400/40"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <FileText className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-blue-500 dark:group-hover:text-cyan-300" />
                  </div>
                  <div className="mt-3 text-sm font-bold text-slate-950 dark:text-white">
                    {doc.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {doc.desc}
                  </p>
                </div>
                <div className="mt-3 font-mono text-[11px] font-semibold text-blue-600 dark:text-cyan-300">
                  {doc.file}
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
