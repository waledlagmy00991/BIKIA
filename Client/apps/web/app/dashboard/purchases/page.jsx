import { cookies } from 'next/headers';
import { getT } from '@/lib/i18n/server';
import { loadPurchaseRequests } from '@/lib/dashboard/stats';
import RequestList from '@/components/orders/RequestList';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('orders.buyerTitle') };
}

export default async function PurchasesPage() {
  const t = await getT();
  const store = await cookies();
  const token = store.get('bikia_access_token')?.value ?? '';
  const { buyer } = await loadPurchaseRequests(token ? `Bearer ${token}` : null);
  return (
    <main className="dash">
      <h1>{t('orders.buyerTitle')}</h1>
      <p className="dash-sub">{t('orders.buyerSub')}</p>
      <RequestList requests={buyer} view="buyer" />
    </main>
  );
}
