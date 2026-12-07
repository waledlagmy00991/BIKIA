'use client';

import { usePreferences } from '@/components/providers/PreferencesProvider';
import RequestsClient from '@/components/orders/RequestsClient';

export default function SellerRequestsPage() {
  const { t } = usePreferences();
  return (
    <main className="dash">
      <h1>{t('orders.sellerTitle')}</h1>
      <p className="dash-sub">{t('orders.sellerSub')}</p>
      <RequestsClient view="seller" next="/dashboard/requests" />
    </main>
  );
}
