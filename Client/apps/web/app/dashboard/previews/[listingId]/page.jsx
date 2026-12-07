'use client';

import { useParams } from 'next/navigation';
import PreviewListingDetail from '@/components/dashboard/PreviewListingDetail';

export default function PreviewListingPage() {
  const { listingId } = useParams();
  return (
    <main className="dash" style={{ paddingTop: 'calc(72px + 24px)' }}>
      <PreviewListingDetail listingId={listingId} />
    </main>
  );
}
