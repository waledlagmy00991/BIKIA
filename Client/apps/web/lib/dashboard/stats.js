import { listBuyerRequests, listSellerRequests } from '@/lib/orders/backend';
import { getAuction, listAuctions, normalizeAuction } from '@/lib/auctions/backend';
import { callBackend } from '@/lib/backend/client';
import { searchListings } from '@/lib/listings/backend';
import { AUCTION_SETTLEMENT_STATES, auctionState } from '@bikia/catalog/auctions';
import { REQUEST_STATUS } from '@bikia/catalog/orders';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const MONTH_BUCKETS = 6;
const WEEK_BUCKETS = 8;
const ACTIVITY_LIMIT = 8;
const INCOMING_LIMIT = 5;

const finite = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const time = (value) => {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? parsed : null;
};

const iso = (ms) => new Date(ms).toISOString();
const monthStart = (ms) => Date.UTC(new Date(ms).getUTCFullYear(), new Date(ms).getUTCMonth(), 1);
const addMonths = (ms, count) => Date.UTC(new Date(ms).getUTCFullYear(), new Date(ms).getUTCMonth() + count, 1);
const within = (at, from, to) => at !== null && at >= from && at < to;
const sum = (list, pick = (item) => item.amount) => list.reduce((total, item) => total + finite(pick(item)), 0);

function requestAmount(request) {
  if (request.total != null) return finite(request.total);
  const quantity = finite(request.acceptedQuantity ?? request.quantity);
  const price = finite(request.acceptedUnitPrice ?? request.unitPrice);
  return Math.round(quantity * price * 100) / 100;
}

function orderDeals(requests, role) {
  return requests
    .filter((request) => request.status === REQUEST_STATUS.PAID)
    .map((request) => ({
      id: `order-${request.id}`,
      kind: 'order',
      role,
      amount: requestAmount(request),
      at: time(request.paidAt) ?? time(request.acceptedAt) ?? time(request.createdAt),
      title: request.listingTitle ?? '',
      href: request.listingId ? `/listings/${request.listingId}` : '',
    }))
    .filter((deal) => deal.at !== null);
}

function isSold(settlement) {
  return (
    settlement?.status === AUCTION_SETTLEMENT_STATES.PAID ||
    settlement?.status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED
  );
}

function auctionDeals(auctions, subject, companyId) {
  const deals = [];
  for (const auction of auctions) {
    const settlement = auction.settlement;
    if (!isSold(settlement)) continue;
    const at =
      time(settlement.winnerPaidAt) ??
      time(settlement.offerAcceptedAt) ??
      time(settlement.closedAt) ??
      time(auction.endAt);
    if (at === null) continue;
    const base = { kind: 'auction', amount: finite(settlement.soldAmount), at, title: auction.title ?? '' };
    const href = `/auctions/${auction.id}`;
    if (
      String(auction.creatorId) === subject ||
      (companyId && String(auction.sellerCompanyId ?? '') === String(companyId))
    )
      deals.push({ ...base, id: `auction-sale-${auction.id}`, role: 'seller', href });
    if (String(settlement.soldToId) === subject)
      deals.push({ ...base, id: `auction-buy-${auction.id}`, role: 'buyer', href });
  }
  return deals;
}

function monthBuckets(now) {
  const first = addMonths(monthStart(now), -(MONTH_BUCKETS - 1));
  return Array.from({ length: MONTH_BUCKETS }, (_, index) => ({
    from: addMonths(first, index),
    to: addMonths(first, index + 1),
  }));
}

function weekBuckets(now) {
  return Array.from({ length: WEEK_BUCKETS }, (_, index) => {
    const to = now + 1 - (WEEK_BUCKETS - 1 - index) * WEEK_MS;
    return { from: to - WEEK_MS, to };
  });
}

function series(buckets, { sales, purchases, orders, deals = [], listings = [], auctions = [], requests = [] }) {
  return buckets.map(({ from, to }) => ({
    at: iso(from),
    end: iso(to - 1),
    sales: sum(sales.filter((deal) => within(deal.at, from, to))),
    purchases: sum(purchases.filter((deal) => within(deal.at, from, to))),
    orders: orders.filter((order) => within(order.at, from, to)).length,
    deals: deals.filter((deal) => within(deal.at, from, to)).length,
    listings: listings.filter((item) => within(time(item.createdAt), from, to)).length,
    auctions: auctions.filter((item) => within(time(item.createdAt) ?? time(item.startAt), from, to)).length,
    requests: requests.filter((item) => within(time(item.createdAt), from, to)).length,
  }));
}

const ORDER_STATUS_TO_ACTIVITY = {
  [REQUEST_STATUS.PENDING]: 'pending',
  [REQUEST_STATUS.ACCEPTED]: 'processing',
  [REQUEST_STATUS.PAID]: 'completed',
  [REQUEST_STATUS.REJECTED]: 'rejected',
  [REQUEST_STATUS.CANCELLED]: 'cancelled',
  [REQUEST_STATUS.EXPIRED]: 'cancelled',
};

function requestActivityTime(request) {
  return (
    time(request.paidAt) ??
    time(request.rejectedAt) ??
    time(request.expiredAt) ??
    time(request.acceptedAt) ??
    time(request.createdAt)
  );
}

function requestActivities(requests, role) {
  return requests
    .map((request) => ({
      id: `request-${role}-${request.id}`,
      status: ORDER_STATUS_TO_ACTIVITY[request.status] ?? 'pending',
      titleKey: `bd.act.${role}.${request.status}`,
      name: request.listingTitle ?? '',
      href: role === 'seller' ? '/dashboard/requests' : '/dashboard/purchases',
      at: requestActivityTime(request),
    }))
    .filter((activity) => activity.at !== null);
}

function auctionActivityStatus(auction, now) {
  if (auction.listingStatus && auction.listingStatus !== 'PUBLISHED') {
    return auction.listingStatus === 'REJECTED' ? 'rejected' : 'pending';
  }
  const state = auctionState(auction, now);
  if (state !== 'ended') return 'active';
  return isSold(auction.settlement) ? 'completed' : 'cancelled';
}

function listingActivities(listings) {
  return listings
    .map((listing) => ({
      id: `listing-${listing.id}`,
      status: 'active',
      titleKey: 'bd.act.listing',
      name: listing.title ?? '',
      href: `/listings/${listing.id}`,
      at: time(listing.createdAt),
    }))
    .filter((activity) => activity.at !== null);
}

function auctionActivities(auctions, subject, companyId, now) {
  return auctions
    .filter(
      (auction) =>
        String(auction.creatorId) === subject ||
        (companyId && String(auction.sellerCompanyId ?? '') === String(companyId)),
    )
    .map((auction) => ({
      id: `auction-${auction.id}`,
      status: auctionActivityStatus(auction, now),
      titleKey: 'bd.act.auction',
      name: auction.title ?? '',
      href: `/auctions/${auction.id}`,
      at: time(auction.createdAt) ?? time(auction.startAt),
    }))
    .filter((activity) => activity.at !== null);
}

function dealActivities(deals) {
  return deals
    .filter((deal) => deal.kind === 'auction')
    .map((deal) => ({
      id: deal.id,
      status: 'completed',
      titleKey: deal.role === 'seller' ? 'bd.act.auctionSold' : 'bd.act.auctionWon',
      name: deal.title,
      href: deal.href,
      at: deal.at,
    }));
}

function incomingRequests(requests) {
  return requests
    .filter((request) => request.status === REQUEST_STATUS.PENDING)
    .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)))
    .map((request) => ({
      id: request.id,
      listingId: request.listingId ?? '',
      title: request.listingTitle ?? '',
      buyer: request.buyerName ?? request.buyer ?? '',
      quantity: finite(request.quantity),
      unit: request.unit ?? '',
      unitPrice: finite(request.unitPrice),
      createdAt: request.createdAt,
      status: request.status,
    }));
}

const countActiveAuction = (auction, now) => ['live', 'ending', 'upcoming'].includes(auctionState(auction, now));

function buildDashboardStats({
  subject,
  companyId,
  buyerRequests = [],
  sellerRequests = [],
  listings = [],
  companyListings = null,
  companyAuctions = null,
  auctions = [],
  availability = {},
  now = Date.now(),
}) {
  const ordersOk = availability.orders !== false;
  const listingsOk = availability.listings !== false;
  const auctionsOk = availability.auctions !== false;

  const buyerDeals = [
    ...orderDeals(buyerRequests, 'buyer'),
    ...auctionDeals(auctions, subject, companyId).filter((d) => d.role === 'buyer'),
  ];
  const sellerDeals = [
    ...orderDeals(sellerRequests, 'seller'),
    ...auctionDeals(auctions, subject, companyId).filter((d) => d.role === 'seller'),
  ];
  const deals = [...buyerDeals, ...sellerDeals];
  const orderEvents = [...buyerRequests, ...sellerRequests].map((request) => ({
    at: time(request.createdAt),
  }));

  const month = monthStart(now);
  const nextMonth = addMonths(month, 1);
  const inMonth = (deal) => within(deal.at, month, nextMonth);
  const ownerMatches = (listing) =>
    [listing.sellerId, listing.ownerId, listing.createdById].filter(Boolean).map(String).includes(subject);
  const myListings = Array.isArray(companyListings) ? companyListings : listings.filter(ownerMatches);
  const isListingActive = (listing) =>
    ['active', 'published'].includes(String(listing.status ?? 'active').toLowerCase());
  const activeListings = myListings.filter(isListingActive);
  const myAuctions = Array.isArray(companyAuctions)
    ? companyAuctions
    : auctions.filter((auction) =>
        companyId
          ? String(auction.sellerCompanyId ?? '') === String(companyId)
          : String(auction.creatorId ?? '') === subject,
      );
  const incoming = incomingRequests(sellerRequests);

  const activity = [
    ...requestActivities(buyerRequests, 'buyer'),
    ...requestActivities(sellerRequests, 'seller'),
    ...listingActivities(myListings),
    ...auctionActivities(auctions, subject, companyId, now),
    ...dealActivities(deals),
  ]
    .sort((first, second) => second.at - first.at)
    .slice(0, ACTIVITY_LIMIT)
    .map((item) => ({ ...item, at: iso(item.at) }));

  const buckets = {
    sales: sellerDeals,
    purchases: buyerDeals,
    orders: orderEvents,
    deals,
    listings: myListings,
    auctions: myAuctions,
    requests: sellerRequests,
  };

  return {
    availability: {
      orders: ordersOk,
      buyerOrders: availability.buyerOrders ?? ordersOk,
      sellerOrders: availability.sellerOrders ?? ordersOk,
      listings: listingsOk,
      auctions: auctionsOk,
    },
    buyerRequests,
    sellerRequests,
    myListings,
    myAuctions,
    orders: {
      total: buyerRequests.length,
      completed: buyerRequests.filter((request) => request.status === REQUEST_STATUS.PAID).length,
      pending: buyerRequests.filter((request) => request.status === REQUEST_STATUS.PENDING).length,
    },
    deals: { total: deals.length, asBuyer: buyerDeals.length, asSeller: sellerDeals.length },
    totals: { sales: sum(sellerDeals), purchases: sum(buyerDeals) },
    month: {
      sales: sum(sellerDeals.filter(inMonth)),
      purchases: sum(buyerDeals.filter(inMonth)),
      orders: orderEvents.filter((order) => within(order.at, month, nextMonth)).length,
      deals: deals.filter(inMonth).length,
    },
    pendingRequests: incoming.length,
    activeListings: activeListings.length,
    activeAuctions: myAuctions.filter(
      (auction) => auction.listingStatus === 'PUBLISHED' && countActiveAuction(auction, now),
    ).length,
    incoming: incoming.slice(0, INCOMING_LIMIT),
    activity,
    chart: {
      monthly: series(monthBuckets(now), buckets),
      weekly: series(weekBuckets(now), buckets),
    },
  };
}

function mapOrderStatus(status) {
  const value = String(status ?? '').toUpperCase();
  if (['ESCROW', 'COMPLETED', 'DISPUTED'].includes(value)) return REQUEST_STATUS.PAID;
  if (value === 'AWAITING_PAYMENT') return REQUEST_STATUS.ACCEPTED;
  if (value === 'CANCELLED' || value === 'REFUNDED') return REQUEST_STATUS.CANCELLED;
  return REQUEST_STATUS.PENDING;
}

const ORDER_SHIPPING_FIELDS = [
  'orderId',
  'shippingStatus',
  'shippingCarrier',
  'trackingNumber',
  'trackingUrl',
  'shippedAt',
  'deliveredAt',
];

function orderShippingFields(source) {
  const fields = {};
  for (const key of ORDER_SHIPPING_FIELDS) {
    fields[key] = source?.[key] ?? null;
  }
  return fields;
}

function normalizeBackendOrder(order) {
  return {
    id: String(order.id),
    orderKind: order.auctionId ? 'auction' : 'listing',
    auctionId: order.auctionId ? String(order.auctionId) : null,
    listingId: String(order.listingId ?? ''),
    listingTitle: order.listing?.title ?? order.productSnapshot?.title ?? '',
    buyerId: String(order.buyerUserId ?? ''),
    buyerUserId: String(order.buyerUserId ?? ''),
    buyerName: order.buyerCompany?.name ?? '',
    sellerId: String(order.sellerCompanyId ?? ''),
    sellerName: order.sellerCompany?.name ?? order.listing?.company?.name ?? '',
    sellerUserId: String(order.listing?.managerId ?? order.listing?.createdById ?? ''),
    quantity: finite(order.quantity),
    unit: order.listing?.unit ?? order.productSnapshot?.unit ?? '',
    unitPrice: order.unitPrice == null ? null : finite(order.unitPrice),
    total: finite(order.amount),
    status: mapOrderStatus(order.status),
    orderStatus: order.status,
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt ?? null,
    deadline: null,
    image: order.image ?? order.listing?.media?.[0]?.url ?? null,
    ...orderShippingFields(order),
    orderId: String(order.id),
  };
}

function mapPrStatus(pr) {
  const orderStatus = String(pr.orderStatus ?? '').toUpperCase();
  if (['ESCROW', 'COMPLETED', 'DISPUTED'].includes(orderStatus)) return REQUEST_STATUS.PAID;
  const raw = String(pr.status ?? '').toLowerCase();
  if (raw === 'approved') return REQUEST_STATUS.ACCEPTED;
  if (raw === 'rejected') return REQUEST_STATUS.REJECTED;
  if (raw === 'cancelled') return REQUEST_STATUS.CANCELLED;
  if (raw === 'expired') return REQUEST_STATUS.EXPIRED;
  if (raw === 'paid') return REQUEST_STATUS.PAID;
  return REQUEST_STATUS.PENDING;
}

function normalizeBackendPurchaseRequest(pr) {
  return {
    id: String(pr.id),
    listingId: String(pr.listingId ?? ''),
    listingTitle: pr.listingTitle ?? '',
    buyerId: String(pr.buyerId ?? ''),
    buyer: pr.buyerName ?? '',
    sellerId: String(pr.sellerId ?? ''),
    quantity: finite(pr.quantity),
    acceptedQuantity: finite(pr.acceptedQuantity ?? pr.quantity),
    unit: pr.unit ?? '',
    unitPrice: finite(pr.unitPrice),
    acceptedUnitPrice: finite(pr.acceptedUnitPrice ?? pr.unitPrice),
    total: pr.total == null ? null : finite(pr.total),
    status: mapPrStatus(pr),
    paidAt: pr.paidAt ?? null,
    createdAt: pr.createdAt ?? null,
    deadline: pr.paymentDeadline ?? pr.responseDeadline ?? null,
    noteToSeller: pr.noteToSeller ?? null,
    image: pr.image ?? pr.listing?.media?.[0]?.url ?? null,
    ...orderShippingFields(pr),
    orderStatus: pr.orderStatus ?? null,
    shippingResponsibility: pr.shippingResponsibility ?? null,
    escrowReleaseAt: pr.escrowReleaseAt ?? null,
  };
}

async function fetchBackendOrdersAndRequests(authHeader, companyId, subject) {
  if (!authHeader || !companyId) return { ok: false, buyer: [], seller: [] };
  const [ordersRes, prRes] = await Promise.all([
    callBackend('/orders', { headers: { Authorization: authHeader }, query: { limit: 100, scope: 'personal' } }),
    callBackend('/purchase-requests', { headers: { Authorization: authHeader }, query: { scope: 'personal' } }),
  ]);
  const buyer = [];
  const seller = [];
  const prOk = prRes?.status === 200;
  const ordersOk = ordersRes?.status === 200;
  const orderByRequest = new Map();
  const standaloneOrders = [];
  if (ordersOk) {
    const items = Array.isArray(ordersRes.data?.data?.items)
      ? ordersRes.data.data.items
      : Array.isArray(ordersRes.data?.data)
        ? ordersRes.data.data
        : [];
    for (const order of items) {
      if (order.purchaseRequestId && prOk) {
        orderByRequest.set(String(order.purchaseRequestId), order);
        continue;
      }
      standaloneOrders.push(normalizeBackendOrder(order));
    }
  }
  if (prOk) {
    const data = prRes.data?.data ?? {};
    const withOrder = (pr) => {
      const normalized = normalizeBackendPurchaseRequest(pr);
      const order = orderByRequest.get(String(pr.id));
      if (order) {
        const merged = orderShippingFields(order);
        merged.orderId = String(order.id);
        Object.assign(normalized, merged);
      }
      return normalized;
    };
    for (const pr of Array.isArray(data.buyer) ? data.buyer : []) buyer.push(withOrder(pr));
    for (const pr of Array.isArray(data.seller) ? data.seller : []) seller.push(withOrder(pr));
  }
  for (const order of standaloneOrders) {
    if (String(order.buyerUserId ?? '') === subject) buyer.push(order);
    if (String(order.sellerUserId ?? '') === subject) seller.push(order);
  }
  return { ok: Boolean(ordersOk || prOk), buyer, seller };
}

async function fetchBackendAuctions(authHeader) {
  if (!authHeader) return { ok: false, items: [] };
  const result = await callBackend('/auctions/mine', {
    headers: { Authorization: authHeader },
    query: { limit: 100 },
  });
  if (!result || result.status !== 200) return { ok: false, items: [] };
  const rawItems = Array.isArray(result.data?.data?.items)
    ? result.data.data.items
    : Array.isArray(result.data?.data)
      ? result.data.data
      : [];
  return { ok: true, items: rawItems.map(normalizeAuction).filter(Boolean) };
}

async function fetchBackendMyListings(authHeader) {
  if (!authHeader) return { ok: false, items: null };
  const result = await callBackend('/listings/mine', {
    headers: { Authorization: authHeader },
    query: { scope: 'personal' },
  });
  if (!result || result.status !== 200) return { ok: false, items: null };
  const rows = Array.isArray(result.data?.data) ? result.data.data : [];
  const items = rows.map((listing) => {
    const mediaImages = Array.isArray(listing.media)
      ? listing.media.filter((item) => item?.url && (!item.type || item.type === 'IMAGE')).map((item) => item.url)
      : [];
    return {
      ...listing,
      href: `/listings/${listing.id}`,
      category: listing.category?.name ?? listing.category ?? '',
      price: Number(listing.price ?? 0).toLocaleString('en-US'),
      priceValue: Number(listing.price ?? 0),
      images: mediaImages.length ? mediaImages : (listing.images ?? []),
      image: mediaImages[0] ?? listing.image ?? '',
    };
  });
  return { ok: true, items };
}

export async function loadPurchaseRequests(authHeader) {
  if (!authHeader) return { buyer: [], seller: [] };
  const result = await callBackend('/purchase-requests', {
    headers: { Authorization: authHeader },
    query: { scope: 'personal' },
  }).catch(() => null);
  if (result?.status !== 200) return { buyer: [], seller: [] };
  const data = result.data?.data ?? {};
  return {
    buyer: (Array.isArray(data.buyer) ? data.buyer : []).map(normalizeBackendPurchaseRequest),
    seller: (Array.isArray(data.seller) ? data.seller : []).map(normalizeBackendPurchaseRequest),
  };
}

export async function loadDashboardStats(subject, now = Date.now(), auth = {}) {
  const [buyer, seller, backendOrders] = await Promise.all([
    auth.authHeader ? Promise.resolve({ ok: false }) : listBuyerRequests(subject).catch(() => ({ ok: false })),
    auth.authHeader ? Promise.resolve({ ok: false }) : listSellerRequests(subject).catch(() => ({ ok: false })),
    fetchBackendOrdersAndRequests(auth.authHeader, auth.companyId, String(subject)).catch(() => ({
      ok: false,
      buyer: [],
      seller: [],
    })),
  ]);
  const [listingsResult, myListingsResult, auctionsResult, backendAuctions] = await Promise.all([
    searchListings({}).catch(() => null),
    fetchBackendMyListings(auth.authHeader).catch(() => ({ ok: false, items: null })),
    listAuctions(now).catch(() => null),
    fetchBackendAuctions(auth.authHeader).catch(() => ({ ok: false, items: [] })),
  ]);
  const rawAuctions = backendAuctions.ok
    ? Array.from(
        new Map(
          [...(auctionsResult ?? []), ...backendAuctions.items].map((auction) => [String(auction.id), auction]),
        ).values(),
      )
    : auctionsResult;
  const auctions = rawAuctions
    ? await Promise.all(
        rawAuctions.map((auction) =>
          auction.settlement ? getAuction(auction.id, now).catch(() => auction) : Promise.resolve(auction),
        ),
      )
    : [];
  const companyAuctionIds = new Set(
    backendAuctions.ok ? backendAuctions.items.map((auction) => String(auction.id)) : [],
  );
  const companyAuctions = backendAuctions.ok
    ? auctions.filter((auction) => companyAuctionIds.has(String(auction.id)))
    : null;
  const buyerRequests = buyer.ok ? buyer.requests : backendOrders.ok ? backendOrders.buyer : [];
  const sellerRequests = seller.ok ? seller.requests : backendOrders.ok ? backendOrders.seller : [];
  const buyerOk = Boolean(buyer.ok || backendOrders.ok);
  const sellerOk = Boolean(seller.ok || backendOrders.ok);
  const availableAuctions = Boolean(auctionsResult || backendAuctions.ok);
  const stats = buildDashboardStats({
    subject,
    companyId: auth.companyId,
    buyerRequests,
    sellerRequests,
    listings: listingsResult ?? [],
    companyListings: myListingsResult.ok ? myListingsResult.items : null,
    companyAuctions,
    auctions: auctions.filter(Boolean),
    availability: {
      orders: buyerOk && sellerOk,
      buyerOrders: buyerOk,
      sellerOrders: sellerOk,
      listings: Boolean(listingsResult || myListingsResult.ok),
      auctions: availableAuctions,
    },
    now,
  });
  return { ...stats, source: 'remote' };
}
