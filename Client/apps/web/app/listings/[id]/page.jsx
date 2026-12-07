'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getPublicListing } from '@/lib/listings/public';
import { notifyDataRefreshEnd } from '@/lib/data-refresh';
import ListingDetails from '@/components/marketplace/listings/details/ListingDetails';
import ListingDetailSkeleton from '@/components/marketplace/listings/details/ListingDetailSkeleton';

export default function ListingDetailsPage() {
  const { id } = useParams();
  const [listing, setListing] = useState(undefined);

  useEffect(() => {
    let live = true;
    setListing(undefined);
    getPublicListing(id)
      .then((item) => {
        if (live) setListing(item);
      })
      .finally(() => {
        if (live) notifyDataRefreshEnd();
      });
    return () => {
      live = false;
    };
  }, [id]);

  if (listing === undefined) return <ListingDetailSkeleton />;
  if (!listing) {
    return (
      <main style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <h1>Listing not found</h1>
      </main>
    );
  }
  return <ListingDetails listing={listing} />;
}
