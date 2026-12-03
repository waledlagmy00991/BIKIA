import { getT } from '@/lib/i18n/server';
import RequestList from '@/components/orders/RequestList';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('orders.sellerTitle') };
}

export default async function SellerRequestsPage() {
  const t = await getT();
  return (
    <main className="dash">
      <h1>{t('orders.sellerTitle')}</h1>
      <p className="dash-sub">{t('orders.sellerSub')}</p>
      <RequestList requests={[]} view="seller" />
    </main>
  );
}
