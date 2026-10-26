import ListingsPage from '@/components/marketplace/ListingsPage';

export const metadata = { title: 'Listings · Bikia' };

export default async function Page({ searchParams }) {
  return <ListingsPage params={await searchParams} />;
}
