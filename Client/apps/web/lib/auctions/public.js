import { advanceAuctionSettlement, publicAuction } from '@bikia/catalog/auctions';
import { callBackend } from '@/lib/backend/client';
import { normalizeAuction } from './normalize';

const asArray = (data) => (Array.isArray(data) ? data : []);

export async function listPublicAuctions(now = Date.now()) {
  const result = await callBackend('/auctions', { query: { limit: 100 } });
  if (!result || result.status !== 200) return [];
  const payload = result.data?.data?.items ?? result.data?.data ?? result.data;
  return asArray(payload)
    .map(normalizeAuction)
    .filter(Boolean)
    .map((auction) => publicAuction(advanceAuctionSettlement(auction, now)));
}

export async function getPublicAuction(id, now = Date.now()) {
  if (!id) return null;
  const [result, bidsResult] = await Promise.all([
    callBackend(`/auctions/${encodeURIComponent(id)}`),
    callBackend(`/auctions/${encodeURIComponent(id)}/bids`),
  ]);
  if (!result || result.status !== 200) return null;
  const normalized = normalizeAuction(result.data?.data ?? result.data);
  if (!normalized || typeof normalized !== 'object') return null;
  const bidHistory = bidsResult?.status === 200 ? asArray(bidsResult.data?.data ?? bidsResult.data) : [];
  return advanceAuctionSettlement({ ...normalized, bidHistory }, now);
}
