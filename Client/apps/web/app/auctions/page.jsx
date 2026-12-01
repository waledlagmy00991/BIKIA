import AuctionsPage from '@/components/marketplace/auctions/AuctionsPage';
import { parseAuctionFilters } from '@bikia/catalog/auctions';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('auctions.docTitle') };
}

export default async function Page({ searchParams }) {
  const filters = parseAuctionFilters(await searchParams);
  return <AuctionsPage filters={filters} />;
}
