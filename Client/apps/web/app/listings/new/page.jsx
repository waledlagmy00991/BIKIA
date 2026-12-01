import ListingWizard from '@/components/marketplace/listings/create/ListingWizard';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('listings.new.docTitle') };
}

export default function Page() {
  return <ListingWizard />;
}
