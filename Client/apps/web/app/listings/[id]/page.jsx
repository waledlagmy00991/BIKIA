import { notFound } from 'next/navigation';
import { getListingById } from '@/lib/listings/backend';
import ListingDetails from '@/components/marketplace/listings/details/ListingDetails';

export default async function ListingDetailsPage({ params }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) notFound();

  return <ListingDetails listing={listing} />;
}
