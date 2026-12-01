'use client';

import { usePreferences } from '@/components/providers/PreferencesProvider';

// Local bilingual helper for the Seller sections (keeps strings out of the shared dictionaries).
export function useSellerT(dict) {
  const { lang, dir } = usePreferences();
  const table = dict[lang] ?? dict.en;
  const s = (key, vars) => {
    let out = table[key] ?? dict.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, v);
    return out;
  };
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EGP', maximumFractionDigits: 0 }).format(n);
  const date = (ts, withTime = false) =>
    new Intl.DateTimeFormat(locale, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(ts);
  return { s, lang, dir, money, date };
}
