'use client';

import { createTranslator } from '@bikia/i18n/dictionaries';
import { usePreferences } from '@/components/providers/PreferencesProvider';

export function useSellerT(prefix) {
  const { lang } = usePreferences();
  return createTranslator(lang, prefix);
}
