import { getT } from '@/lib/i18n/server';
import StatDetailsClient from '@/components/dashboard/StatDetailsClient';

export const dynamic = 'force-dynamic';

const TITLE_KEYS = {
  orders: 'bd.stat.orders',
  deals: 'bd.stat.deals',
  sales: 'bd.stat.sales',
  purchases: 'bd.stat.purchases',
  month: 'bd.stat.month',
  requests: 'bd.stat.requests',
  listings: 'bd.stat.listings',
  auctions: 'bd.stat.auctions',
};

export async function generateMetadata({ params }) {
  const { metric } = await params;
  const t = await getT();
  const key = TITLE_KEYS[metric] ?? 'bd.chart.overview';
  return { title: t(key) };
}

export default async function DashboardStatPage({ params }) {
  const { metric } = await params;
  return <StatDetailsClient metric={metric} />;
}
