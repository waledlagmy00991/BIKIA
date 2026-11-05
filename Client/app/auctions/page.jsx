import AuctionsPage from '@/components/marketplace/AuctionsPage';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('auctions.docTitle') };
}

export default function Page() {
  return <AuctionsPage />;
}
