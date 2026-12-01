import { advanceAuctionSettlement, publicAuction } from '@bikia/catalog/auctions';
import { callBackend } from '@/lib/backend/client';

const asArray = (data) => (Array.isArray(data) ? data : []);

async function remoteAuctions() {
  const result = await callBackend('/auctions');
  if (!result || result.status !== 200) return [];
  return asArray(result.data?.data ?? result.data);
}

function settledAuction(auction, now) {
  return advanceAuctionSettlement(auction, now);
}

export async function listAuctions(now = Date.now()) {
  const auctions = await remoteAuctions();
  return auctions.map((auction) => publicAuction(settledAuction(auction, now)));
}

export async function listSellerAuctions(sellerId, now = Date.now()) {
  const auctions = await remoteAuctions();
  return auctions
    .filter((auction) => String(auction.creatorId ?? auction.sellerId ?? '') === String(sellerId))
    .map((auction) => settledAuction(auction, now));
}

export async function getAuction(id, now = Date.now()) {
  const result = await callBackend(`/auctions/${encodeURIComponent(id)}`);
  if (!result || result.status !== 200) return null;
  const auction = result.data?.data ?? result.data;
  if (!auction || typeof auction !== 'object') return null;
  return settledAuction(auction, now);
}
