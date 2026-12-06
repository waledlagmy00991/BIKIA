import { getT } from '@/lib/i18n/server';
import ListingDetailSkeleton from '@/components/marketplace/listings/details/ListingDetailSkeleton';

export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" aria-label={t('common.loading')}>
      <ListingDetailSkeleton />
    </div>
  );
}
