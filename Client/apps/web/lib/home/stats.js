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

export async function getHomeStats() {
  const result = await callBackend('/stats', { timeout: 5000 });
  if (!result || result.status !== 200) return [];
  const data = result.data?.data ?? result.data;
  if (!data || typeof data !== 'object') return [];

  return CARDS.map(({ id, icon, key, unit }) => {
    const value = toNumber(data[key]);
    return value === null ? null : { id, icon, value: Math.max(0, Math.round(value)), unit };
  }).filter(Boolean);
}
