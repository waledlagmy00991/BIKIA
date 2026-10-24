import { cookies } from 'next/headers';
import { LANG_COOKIE, THEME_COOKIE, normalizeLang, normalizeTheme } from './config';
import { translate } from './dictionaries';

/** The visitor's language from its cookie (English when there is none). Server-side only. */
export async function getLang() {
  return normalizeLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** The saved theme ('dark' | 'light'), or null when the visitor has not chosen one yet. Server-side only. */
export async function getTheme() {
  return normalizeTheme((await cookies()).get(THEME_COOKIE)?.value);
}

/** A translate function bound to the visitor's language, for Server Components: `const t = await getT();` */
export async function getT() {
  const lang = await getLang();
  return (key) => translate(lang, key);
}
