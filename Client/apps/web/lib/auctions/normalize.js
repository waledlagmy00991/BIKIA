const asArray = (data) => (Array.isArray(data) ? data : []);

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
      rejectedWinnerId: null,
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
      rejectedWinnerId: null,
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
    winnerBid: raw.winnerBid ?? null,
    offeredToBid: raw.offeredToBid ?? null,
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
