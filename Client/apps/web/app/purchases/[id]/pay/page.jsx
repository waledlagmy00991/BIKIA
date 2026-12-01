import PayPageClient from '@/components/orders/PayPageClient';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('orders.payTitle') };
}

export default function PayPage() {
  return <PayPageClient />;
}
