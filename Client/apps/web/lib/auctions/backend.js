import { cookies } from 'next/headers';
import { advanceAuctionSettlement, publicAuction } from '@bikia/catalog/auctions';
import { callBackend } from '@/lib/backend/client';
import { normalizeAuction } from './normalize';

export { normalizeAuction };

const asArray = (data) => (Array.isArray(data) ? data : []);

async function authHeaders() {
  try {
    const store = await cookies();
    const token = store.get('bikia_access_token')?.value;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function remoteAuctions(path = '/auctions', headers = {}) {
  const result = await callBackend(path, { headers, query: { limit: 100 } });
  if (!result) {
    console.error(`Auction request failed: backend did not respond for ${path}`);
    return [];
  }
  if (result.status !== 200) {
    console.error(
      `Auction request failed with status ${result.status} for ${path}:`,
      result.data?.message ?? result.data?.error ?? 'No error message returned',
    );
    return [];
  }
  const payload = result.data?.data?.items ?? result.data?.data ?? result.data;
  return asArray(payload).map(normalizeAuction).filter(Boolean);
}

function settledAuction(auction, now) {
  return advanceAuctionSettlement(auction, now);
}

export async function listAuctions(now = Date.now()) {
  const auctions = await remoteAuctions();
  return auctions.map((auction) => publicAuction(settledAuction(auction, now)));
}

export async function listSellerAuctions(now = Date.now()) {
  const auctions = await remoteAuctions('/auctions/mine', await authHeaders());
  return auctions.map((auction) => settledAuction(auction, now));
}

export async function getAuction(id, now = Date.now(), authHeader = null) {
  const headers = authHeader ? { Authorization: authHeader } : await authHeaders();
  const [result, bidsResult] = await Promise.all([
    callBackend(`/auctions/${encodeURIComponent(id)}`, { headers }),
    callBackend(`/auctions/${encodeURIComponent(id)}/bids`),
  ]);
  if (!result || result.status !== 200) return null;
  const normalized = normalizeAuction(result.data?.data ?? result.data);
  if (!normalized || typeof normalized !== 'object') return null;
  const bidHistory = bidsResult?.status === 200 ? asArray(bidsResult.data?.data ?? bidsResult.data) : [];
  return settledAuction({ ...normalized, bidHistory }, now);
}
