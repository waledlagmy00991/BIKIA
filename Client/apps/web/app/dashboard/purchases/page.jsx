'use client';

import { usePreferences } from '@/components/providers/PreferencesProvider';
import RequestsClient from '@/components/orders/RequestsClient';

export default function PurchasesPage() {
  const { t } = usePreferences();
  return (
    <main className="dash">
      <h1>{t('orders.buyerTitle')}</h1>
      <p className="dash-sub">{t('orders.buyerSub')}</p>
      <RequestsClient view="buyer" next="/dashboard/purchases" />
    </main>
  );
}
