import { cookies } from 'next/headers';
import { LANG_COOKIE, THEME_COOKIE, normalizeLang, normalizeTheme } from '@bikia/i18n/config';
import { translate } from '@bikia/i18n/dictionaries';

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
