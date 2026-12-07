import { cookies } from 'next/headers';
import { advanceAuctionSettlement, publicAuction } from '@bikia/catalog/auctions';
import { callBackend } from '@/lib/backend/client';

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

function mapOwnDeposit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const status = String(raw.status ?? '').toUpperCase();
  const mapped = status === 'PAID' || status === 'RETAINED' || status === 'APPLIED' ? 'held' : status.toLowerCase();
  return {
    amount: raw.amount != null ? Number(raw.amount) : 0,
    status: mapped,
    paidAt: raw.paidAt ?? null,
  };
}

function extractImages(listing) {
  const media = asArray(listing?.media);
  return media.filter((item) => item?.url && (!item.type || item.type === 'IMAGE')).map((item) => item.url);
}

function extractVideos(listing) {
  const media = asArray(listing?.media);
  return media.filter((item) => item?.url && item.type === 'VIDEO').map((item) => item.url);
}

function buildLocation(listing) {
  if (!listing) return '';
  const parts = [listing.city, listing.governorate].filter(Boolean);
  return [...new Set(parts)].join(', ');
}

function buildSettlement(raw) {
  const status = String(raw.status ?? '').toUpperCase();
  const winnerBid = raw.winnerBid ?? null;
  const offeredToBid = raw.offeredToBid ?? null;
  const isoOrNull = (value) => (value ? new Date(value).toISOString() : null);

  if (status === 'ENDED' && (raw.sellerReviewPending || raw.sellerDecision?.status === 'PENDING')) {
    return {
      status: 'seller-review',
      winnerId: winnerBid?.companyId ? String(winnerBid.companyId) : null,
      winnerAmount: winnerBid ? Number(winnerBid.amount) : null,
      rejectedWinnerId: null,
      paymentDeadline: null,
      secondBidderId: null,
      secondBidAmount: null,
      offerDeadline: null,
      soldAmount: null,
      soldToId: null,
    };
  }

  if (status === 'NO_SALE' && raw.sellerDecision?.status === 'REJECTED' && raw.rejectedBid) {
    return {
      status: raw.sellerDecision.offeredToBidId ? 'seller-rejected-expired' : 'seller-rejected-closed',
      rejectedWinnerId: String(raw.rejectedBid.companyId),
      winnerAmount: Number(raw.rejectedBid.amount),
    };
  }

  if (status === 'AWAITING_WINNER_PAYMENT' && winnerBid) {
    return {
      status: 'awaiting-payment',
      winnerId: String(winnerBid.companyId),
      winnerAmount: Number(winnerBid.amount),
      paymentDeadline: isoOrNull(raw.winnerPaymentDeadline),
      winnerPaidAt: null,
      secondBidderId: null,
      secondBidAmount: null,
      offerCreatedAt: null,
      offerDeadline: null,
      offerAcceptedAt: null,
      soldAmount: null,
      soldToId: null,
      newDepositCharged: false,
      closedAt: null,
    };
  }

  if (status === 'OFFERED_TO_SECOND_BIDDER' && offeredToBid) {
    return {
      status: 'second-offer',
      winnerId: winnerBid ? String(winnerBid.companyId) : null,
      winnerAmount: winnerBid ? Number(winnerBid.amount) : null,
      rejectedWinnerId: raw.sellerDecision?.status === 'REJECTED' && winnerBid ? String(winnerBid.companyId) : null,
      paymentDeadline: isoOrNull(raw.winnerPaymentDeadline),
      winnerPaidAt: null,
      secondBidderId: String(offeredToBid.companyId),
      secondBidAmount: Number(offeredToBid.amount),
      offerCreatedAt: null,
      offerDeadline: isoOrNull(raw.secondBidderPaymentDeadline),
      offerAcceptedAt: null,
      soldAmount: null,
      soldToId: null,
      newDepositCharged: false,
      closedAt: null,
    };
  }

  if (status === 'SOLD') {
    const soldBid = winnerBid ?? offeredToBid;
    return {
      status: 'paid',
      winnerId: winnerBid ? String(winnerBid.companyId) : null,
      winnerAmount: winnerBid ? Number(winnerBid.amount) : null,
      rejectedWinnerId:
        raw.sellerDecision?.status === 'REJECTED' && raw.rejectedBid ? String(raw.rejectedBid.companyId) : null,
      paymentDeadline: null,
      winnerPaidAt: raw.updatedAt ?? null,
      secondBidderId: offeredToBid ? String(offeredToBid.companyId) : null,
      secondBidAmount: offeredToBid ? Number(offeredToBid.amount) : null,
      offerCreatedAt: null,
      offerDeadline: null,
      offerAcceptedAt: null,
      soldAmount: soldBid ? Number(soldBid.amount) : null,
      soldToId: soldBid ? String(soldBid.companyId) : null,
      newDepositCharged: false,
      closedAt: raw.updatedAt ?? null,
    };
  }

  return null;
}

export function normalizeAuction(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.listing && raw.title && raw.startAt !== undefined) {
    return {
      ...raw,
      durationDays: raw.durationDays != null ? Number(raw.durationDays) : null,
      listingStatus: raw.listingStatus ?? raw.listing?.status ?? null,
      startedAt: raw.startedAt ?? null,
      endAt: raw.endsAt ?? raw.endAt ?? null,
    };
  }
  const listing = raw.listing ?? {};
  const media = asArray(listing.media);
  const images = extractImages(listing);
  const videos = extractVideos(listing);
  const startingPrice = Number(raw.startingPrice ?? listing.price ?? 0);
  const highestAmount = raw.highestBid?.amount != null ? Number(raw.highestBid.amount) : null;
  const minimumBidIncrement = raw.minimumBidIncrement != null ? Number(raw.minimumBidIncrement) : null;
  const rawBids = Array.isArray(raw.bids) ? raw.bids.length : raw.bids;
  const bidsCount = Number(raw._count?.bids ?? raw.bidsCount ?? rawBids ?? 0);
  const currentBid = highestAmount != null ? highestAmount : startingPrice;
  const minimumNextBid =
    Number.isFinite(minimumBidIncrement) && minimumBidIncrement > 0 ? currentBid + minimumBidIncrement : null;
  const participantCount = Number(raw.participantCount ?? raw._count?.deposits ?? 0);
  const viewerDeposit = mapOwnDeposit(raw.ownDeposit ?? raw.viewerDeposit);
  const startedAt = raw.startedAt ?? null;
  const startAt = startedAt ?? raw.startsAt ?? raw.startAt ?? null;
  const endAt = raw.endsAt ?? raw.endAt ?? null;

  return {
    id: String(raw.id),
    listingId: raw.listingId ? String(raw.listingId) : undefined,
    status: raw.status ?? 'SCHEDULED',
    listingStatus: listing.status ?? raw.listingStatus ?? null,
    title: listing.title ?? raw.title ?? '',
    category: listing.category?.name ?? raw.category ?? 'General',
    condition: String(listing.condition ?? raw.condition ?? 'used').toLowerCase(),
    description: listing.description ?? raw.description ?? '',
    location: buildLocation(listing) || raw.location || '',
    quantity: Number(listing.totalQuantity ?? raw.quantity ?? 0),
    unit: listing.unit ?? raw.unit ?? '',
    quantityNotes: raw.quantityNotes ?? '',
    image: images[0] ?? raw.image ?? '',
    images,
    videos,
    media,
    sellerCompany: listing.company?.name ?? raw.sellerCompany ?? 'BIKIA Seller',
    shippingResponsibility: listing.shippingResponsibility ?? raw.shippingResponsibility ?? null,
    sellerCompanyId: listing.companyId ? String(listing.companyId) : String(raw.sellerCompanyId ?? ''),
    creatorId: listing.createdById ? String(listing.createdById) : String(raw.creatorId ?? ''),
    viewerIsSeller: raw.viewerIsSeller === true,
    viewerCanDecideSeller: raw.viewerCanDecideSeller === true,
    sellerReviewPending: raw.sellerReviewPending === true,
    sellerDecision: raw.sellerDecision && typeof raw.sellerDecision === 'object' ? raw.sellerDecision : null,
    winnerBid: raw.winnerBid ?? null,
    offeredToBid: raw.offeredToBid ?? null,
    rejectedBid: raw.rejectedBid ?? null,
    startingPrice,
    currentBid,
    minimumBidIncrement,
    minimumNextBid,
    durationDays: raw.durationDays != null ? Number(raw.durationDays) : null,
    depositAmount: raw.depositAmount != null ? Number(raw.depositAmount) : null,
    reservePrice: raw.reservePrice != null ? Number(raw.reservePrice) : null,
    viewerMustWaitForOtherCompany: raw.viewerMustWaitForOtherCompany === true,
    bids: bidsCount,
    participantCount,
    startAt,
    startedAt,
    endAt,
    createdAt: raw.createdAt ?? null,
    viewerDeposit,
    participants: asArray(raw.participants),
    settlement: buildSettlement(raw),
  };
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
