import ListingsPage from '@/components/marketplace/ListingsPage';

export const metadata = { title: 'Listings · Bikia' };

// searchParams is a Promise in this version of Next.js; the filters live in the URL (?q=…&category=…) so searches can be shared and bookmarked.
export default async function Page({ searchParams }) {
  return <ListingsPage params={await searchParams} />;
}
