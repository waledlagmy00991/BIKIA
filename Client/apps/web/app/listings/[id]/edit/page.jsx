import EditListingClient from '@/components/marketplace/listings/edit/EditListingClient';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('listings.edit.docTitle') };
}

export default async function EditListingPage({ params }) {
  const { id } = await params;
  return <EditListingClient listingId={id} />;
}
