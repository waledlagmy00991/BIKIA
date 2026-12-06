import { callBackend } from '@/lib/backend/client';

const CARDS = [
  { id: 'users', icon: 'users', key: 'users' },
  { id: 'listings', icon: 'boxes', key: 'publishedListings' },
  { id: 'auctions', icon: 'gavel', key: 'liveAuctions' },
  { id: 'deals', icon: 'handshake', key: 'completedOrders' },
  { id: 'volume', icon: 'weight', key: 'tradedValue', unit: 'egp' },
  { id: 'earnings', icon: 'shield', key: 'platformEarnings', unit: 'egp' },
];

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const toSeries = (value) => {
  if (!Array.isArray(value) || value.length < 2) return null;
  return value.map((item) => Math.max(0, Math.round(toNumber(item) ?? 0)));
};

const toTrend = (value) => {
  if (!value || typeof value !== 'object') return null;
  const recent = toNumber(value.recent);
  const prior = toNumber(value.prior);
  if (recent === null || prior === null) return null;
  return { recent: Math.max(0, Math.round(recent)), prior: Math.max(0, Math.round(prior)) };
};

export async function getHomeStats() {
  const result = await callBackend('/stats', { timeout: 5000 });
  if (!result || result.status !== 200) return [];
  const data = result.data?.data ?? result.data;
  if (!data || typeof data !== 'object') return [];

  return CARDS.map(({ id, icon, key, unit }) => {
    const value = toNumber(data[key]);
    if (value === null) return null;
    return {
      id,
      icon,
      value: Math.max(0, Math.round(value)),
      unit,
      series: toSeries(data.trends?.[key]),
      trend: toTrend(data.comparison?.[key]),
    };
  }).filter(Boolean);
}
