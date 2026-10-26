import { cookies } from 'next/headers';
import { LANG_COOKIE, THEME_COOKIE, normalizeLang, normalizeTheme } from './config';
import { translate } from './dictionaries';

export async function getLang() {
  return normalizeLang((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getTheme() {
  return normalizeTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function getT() {
  const lang = await getLang();
  return (key) => translate(lang, key);
}
