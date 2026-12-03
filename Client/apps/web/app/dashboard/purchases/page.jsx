import { getT } from '@/lib/i18n/server';
import RequestList from '@/components/orders/RequestList';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('orders.buyerTitle') };
}

export default async function PurchasesPage() {
  const t = await getT();
  return (
    <main className="dash">
      <h1>{t('orders.buyerTitle')}</h1>
      <p className="dash-sub">{t('orders.buyerSub')}</p>
      <RequestList requests={[]} view="buyer" />
    </main>
  );
}
