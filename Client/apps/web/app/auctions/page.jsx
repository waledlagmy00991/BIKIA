'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { parseAuctionFilters } from '@bikia/catalog/auctions';
import AuctionsPage from '@/components/marketplace/auctions/AuctionsPage';
import AuctionsPageSkeleton from '@/components/marketplace/auctions/AuctionsPageSkeleton';

function AuctionsBrowser() {
  const searchParams = useSearchParams();
  const params = Object.fromEntries(searchParams.entries());
  const filters = parseAuctionFilters(params);
  return <AuctionsPage filters={filters} />;
}

export default function Page() {
  return (
    <Suspense fallback={<AuctionsPageSkeleton />}>
      <AuctionsBrowser />
    </Suspense>
  );
}
