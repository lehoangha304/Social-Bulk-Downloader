import React, { useEffect, useState } from 'react';
import { TRANSLATIONS, type Lang } from './data/translations';
import { Navbar } from './components/Navbar';
import { HeroSimulator } from './components/HeroSimulator';
import { FeaturesBento } from './components/FeaturesBento';
import { InstallGuide } from './components/InstallGuide';
import { UsageGuide } from './components/UsageGuide';
import { TrustSection } from './components/TrustSection';
import { FaqSection } from './components/FaqSection';
import { Footer } from './components/Footer';

const LANG_KEY = 'sbd-lang';
const THEME_KEY = 'sbd-theme';

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const copy = TRANSLATIONS[lang];

  return (
    <div className="bg-grid-pattern relative min-h-screen transition-colors duration-300">
      <Navbar
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'vi' : 'en'))}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        copy={copy.nav}
      />

      <main>
        <HeroSimulator heroCopy={copy.hero} simCopy={copy.simulator} />
        <FeaturesBento copy={copy.features} />
        <InstallGuide copy={copy.install} />
        <UsageGuide copy={copy.guide} />
        <TrustSection copy={copy.trust} />
        <FaqSection copy={copy.faq} />
      </main>

      <Footer copy={copy.footer} />
    </div>
  );
};

export default App;
