'use client';

import { usePreferences } from '@/components/providers/PreferencesProvider';
import SupportListClient from '@/components/support/SupportListClient';

export default function SupportPage() {
  const { t } = usePreferences();
  return (
    <main className="dash">
      <h1>{t('support.title')}</h1>
      <p className="dash-sub">{t('support.sub')}</p>
      <SupportListClient />
    </main>
  );
}
