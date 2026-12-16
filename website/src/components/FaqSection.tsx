import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SiteCopy } from '../data/translations';

interface FaqSectionProps {
  copy: SiteCopy['faq'];
}

export const FaqSection: React.FC<FaqSectionProps> = ({ copy }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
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

        <div className="mt-10 space-y-3.5">
          {copy.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="glass-card overflow-hidden rounded-2xl transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                >
                  <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                      isOpen ? 'rotate-180 text-blue-600 dark:text-cyan-300' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-200/70 px-6 pt-4 pb-5 text-sm leading-relaxed text-slate-600 dark:border-white/10 dark:text-slate-300">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
