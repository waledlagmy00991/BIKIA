import { getT } from '@/lib/i18n/server';
import ListingsPageSkeleton from '@/components/marketplace/listings/ListingsPageSkeleton';

export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" aria-label={t('common.loading')}>
      <ListingsPageSkeleton />
    </div>
  );
}
