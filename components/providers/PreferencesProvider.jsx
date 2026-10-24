'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COOKIE_MAX_AGE, DIRS, LANG_COOKIE, THEME_COOKIE, normalizeLang } from '@/lib/i18n/config';
import { translate } from '@/lib/i18n/dictionaries';

/* start context */
/*
   The one place that owns the visitor's theme and language (do not add a second provider).
   - Both choices are stored in cookies, so the server renders the correct <html lang dir data-theme> and text.
   - An inline script in app/layout.jsx sets data-theme before first paint (saved choice, else the system preference).
   - The theme switch itself is drawn with CSS from [data-theme], so it never needs to match server markup.
*/
const Ctx = createContext(null);

const writeCookie = (name, value) => {
  document.cookie = `${name}=${value}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
};
const hasCookie = (name) => document.cookie.split('; ').some((c) => c.startsWith(`${name}=`));
const systemTheme = () => (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
/* end context */

/* start provider */
export function PreferencesProvider({ initialLang, initialTheme, children }) {
  const router = useRouter();
  const [lang, setLangState] = useState(initialLang);
  const [theme, setThemeState] = useState(initialTheme); // null until the effect below reads the real value

  // pick up what the head script decided (saved cookie or system preference)
  useEffect(() => {
    setThemeState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    // with no saved choice the site follows the system theme live
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      if (hasCookie(THEME_COOKIE)) return;
      const next = systemTheme();
      document.documentElement.dataset.theme = next;
      setThemeState(next);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const setTheme = useCallback((next) => {
    const value = next === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = value;
    writeCookie(THEME_COOKIE, value);
    setThemeState(value);
  }, []);

  const setLang = useCallback((next) => {
    const value = normalizeLang(next);
    if (value === document.documentElement.lang) return;
    const root = document.documentElement;
    root.lang = value;
    root.dir = DIRS[value];
    writeCookie(LANG_COOKIE, value);
    setLangState(value);
    router.refresh(); // Server Components (Home, Dashboard) re-render in the new language
  }, [router]);

  const value = useMemo(() => ({
    lang,
    dir: DIRS[lang],
    theme,
    setTheme,
    toggleTheme: () => setTheme((document.documentElement.dataset.theme === 'light') ? 'dark' : 'light'),
    setLang,
    t: (key) => translate(lang, key),
  }), [lang, theme, setTheme, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
/* end provider */

/** `const { t, lang, theme, toggleTheme, setLang } = usePreferences();` (client components only) */
export function usePreferences() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePreferences must be used inside <PreferencesProvider>.');
  return v;
}
