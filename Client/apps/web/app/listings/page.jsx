import ListingsPage from '@/components/marketplace/listings/ListingsPage';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('listings.docTitle') };
}

export default async function Page({ searchParams }) {
  return <ListingsPage params={await searchParams} />;
}
