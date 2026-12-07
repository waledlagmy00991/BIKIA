'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getPublicAuction } from '@/lib/auctions/public';
import { notifyDataRefreshEnd } from '@/lib/data-refresh';
import AuctionDetails from '@/components/marketplace/auctions/details/AuctionDetails';
import AuctionDetailSkeleton from '@/components/marketplace/auctions/details/AuctionDetailSkeleton';

export default function AuctionDetailsPage() {
  const { id } = useParams();
  const [auction, setAuction] = useState(undefined);

  useEffect(() => {
    let live = true;
    setAuction(undefined);
    getPublicAuction(id)
      .then((item) => {
        if (live) setAuction(item);
      })
      .finally(() => {
        if (live) notifyDataRefreshEnd();
      });
    return () => {
      live = false;
    };
  }, [id]);

  if (auction === undefined) return <AuctionDetailSkeleton />;
  if (!auction) {
    return (
      <main style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <h1>Auction not found</h1>
      </main>
    );
  }
  return <AuctionDetails auction={auction} />;
}
