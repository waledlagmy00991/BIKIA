import { getT } from '@/lib/i18n/server';
import AuctionDetailSkeleton from '@/components/marketplace/auctions/details/AuctionDetailSkeleton';

export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" aria-label={t('common.loading')}>
      <AuctionDetailSkeleton />
    </div>
  );
}
