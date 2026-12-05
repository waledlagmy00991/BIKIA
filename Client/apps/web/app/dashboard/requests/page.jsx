import { cookies } from 'next/headers';
import { getT } from '@/lib/i18n/server';
import { loadPurchaseRequests } from '@/lib/dashboard/stats';
import RequestList from '@/components/orders/RequestList';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('orders.sellerTitle') };
}

export default async function SellerRequestsPage() {
  const t = await getT();
  const store = await cookies();
  const token = store.get('bikia_access_token')?.value ?? '';
  const { seller } = await loadPurchaseRequests(token ? `Bearer ${token}` : null);
  return (
    <main className="dash">
      <h1>{t('orders.sellerTitle')}</h1>
      <p className="dash-sub">{t('orders.sellerSub')}</p>
      <RequestList requests={seller} view="seller" />
    </main>
  );
}
