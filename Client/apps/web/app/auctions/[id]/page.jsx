import { notFound } from 'next/navigation';
import AuctionDetails from '@/components/marketplace/auctions/details/AuctionDetails';
import { getAuction } from '@/lib/auctions/backend';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('auc.details.docTitle') };
}

export default async function AuctionDetailsPage({ params }) {
  const { id } = await params;
  const auction = await getAuction(id);
  if (!auction) notFound();

  return <AuctionDetails auction={auction} />;
}
