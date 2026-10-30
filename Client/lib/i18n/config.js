export const LANGS = ['en', 'ar'];
export const DEFAULT_LANG = 'en';
export const DIRS = { en: 'ltr', ar: 'rtl' };
export const LANG_COOKIE = 'bikia-lang';
export const THEME_COOKIE = 'bikia-theme';
export const THEMES = ['dark', 'light'];
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year, in seconds

export const normalizeLang = (v) => (LANGS.includes(v) ? v : DEFAULT_LANG);
export const normalizeTheme = (v) => (THEMES.includes(v) ? v : null);
