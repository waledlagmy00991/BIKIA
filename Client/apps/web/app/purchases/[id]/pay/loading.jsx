import { getT } from '@/lib/i18n/server';
import PayCardSkeleton from '@/components/orders/PayCardSkeleton';

export default async function Loading() {
  const t = await getT();
  return (
    <main className="dash" role="status" aria-label={t('common.loading')}>
      <PayCardSkeleton />
    </main>
  );
}
