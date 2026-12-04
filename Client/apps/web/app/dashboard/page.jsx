import { cookies } from "next/headers";
import { getT } from "@/lib/i18n/server";
import { searchListings } from "@/lib/listings/backend";
import { loadDashboardStats as loadRemoteDashboardStats } from "@/lib/dashboard/stats";
import DashboardClient from "@/components/dashboard/DashboardClient";
import {
  AUCTION_SETTLEMENT_STATES,
  auctionState,
} from "@bikia/catalog/auctions";
import { REQUEST_STATUS } from "@bikia/catalog/orders";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("dash.title") };
}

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
  const parsed = Date.parse(value ?? "");
  return Number.isFinite(parsed) ? parsed : null;
};

const iso = (ms) => new Date(ms).toISOString();
const monthStart = (ms) =>
  Date.UTC(new Date(ms).getUTCFullYear(), new Date(ms).getUTCMonth(), 1);
const addMonths = (ms, count) =>
  Date.UTC(
    new Date(ms).getUTCFullYear(),
    new Date(ms).getUTCMonth() + count,
    1,
  );
const within = (at, from, to) => at !== null && at >= from && at < to;
const sum = (list, pick = (item) => item.amount) =>
  list.reduce((total, item) => total + finite(pick(item)), 0);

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
      kind: "order",
      role,
      amount: requestAmount(request),
      at:
        time(request.paidAt) ??
        time(request.acceptedAt) ??
        time(request.createdAt),
      title: request.listingTitle ?? "",
      href: request.listingId ? `/listings/${request.listingId}` : "",
    }))
    .filter((deal) => deal.at !== null);
}

function isSold(settlement) {
  return (
    settlement?.status === AUCTION_SETTLEMENT_STATES.PAID ||
    settlement?.status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED
  );
}

function auctionDeals(auctions, subject) {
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
    const base = {
      kind: "auction",
      amount: finite(settlement.soldAmount),
      at,
      title: auction.title ?? "",
    };
    const href = `/auctions/${auction.id}`;
    if (String(auction.creatorId) === subject)
      deals.push({
        ...base,
        id: `auction-sale-${auction.id}`,
        role: "seller",
        href,
      });
    if (String(settlement.soldToId) === subject)
      deals.push({
        ...base,
        id: `auction-buy-${auction.id}`,
        role: "buyer",
        href,
      });
  }
  return deals;
}

function buildBuyerAuctionOrders(auctions, subject) {
  const orders = [];
  for (const auction of auctions) {
    const settlement = auction.settlement;
    if (!settlement) continue;
    const status = String(settlement.status ?? "").toLowerCase();
    const isWinner = String(settlement.winnerId ?? "") === subject;
    const isBuyer = String(settlement.soldToId ?? "") === subject;
    const awaitingPayment =
      status === AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT && isWinner;
    const paid =
      (status === AUCTION_SETTLEMENT_STATES.PAID ||
        status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED) &&
      isBuyer;
    if (!awaitingPayment && !paid) continue;
    orders.push({
      id: String(auction.id),
      sourceId: String(auction.id),
      kind: "auction",
      title: auction.title ?? auction.listing?.title ?? "",
      href: `/auctions/${auction.id}`,
      seller:
        auction.sellerName ?? auction.creatorName ?? auction.seller?.name ?? "",
      quantity: auction.quantity ?? auction.listing?.quantity ?? null,
      unit: auction.unit ?? auction.listing?.unit ?? "",
      unitPrice: null,
      amount: finite(
        awaitingPayment ? settlement.winnerAmount : settlement.soldAmount,
      ),
      status: awaitingPayment ? "accepted" : "paid",
      deadline: awaitingPayment ? (settlement.paymentDeadline ?? null) : null,
      createdAt:
        settlement.winnerPaidAt ??
        settlement.offerAcceptedAt ??
        settlement.closedAt ??
        auction.endAt ??
        auction.createdAt ??
        null,
      fulfillmentStatus:
        auction.fulfillmentStatus ?? settlement.fulfillmentStatus ?? "",
    });
  }
  return orders;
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

function series(buckets, { sales, purchases, orders }) {
  return buckets.map(({ from, to }) => ({
    at: iso(from),
    end: iso(to - 1),
    sales: sum(sales.filter((deal) => within(deal.at, from, to))),
    purchases: sum(purchases.filter((deal) => within(deal.at, from, to))),
    orders: orders.filter((order) => within(order.at, from, to)).length,
  }));
}

const ORDER_STATUS_TO_ACTIVITY = {
  [REQUEST_STATUS.PENDING]: "pending",
  [REQUEST_STATUS.ACCEPTED]: "processing",
  [REQUEST_STATUS.PAID]: "completed",
  [REQUEST_STATUS.REJECTED]: "rejected",
  [REQUEST_STATUS.CANCELLED]: "cancelled",
  [REQUEST_STATUS.EXPIRED]: "cancelled",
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
      status: ORDER_STATUS_TO_ACTIVITY[request.status] ?? "pending",
      titleKey: `bd.act.${role}.${request.status}`,
      name: request.listingTitle ?? "",
      href: role === "seller" ? "/dashboard/requests" : "/dashboard/purchases",
      at: requestActivityTime(request),
    }))
    .filter((activity) => activity.at !== null);
}

function auctionActivityStatus(auction, now) {
  const state = auctionState(auction, now);
  if (state !== "ended") return "active";
  return isSold(auction.settlement) ? "completed" : "cancelled";
}

function listingActivities(listings) {
  return listings
    .map((listing) => ({
      id: `listing-${listing.id}`,
      status: "active",
      titleKey: "bd.act.listing",
      name: listing.title ?? "",
      href: `/listings/${listing.id}`,
      at: time(listing.createdAt),
    }))
    .filter((activity) => activity.at !== null);
}

function auctionActivities(auctions, subject, now) {
  return auctions
    .filter((auction) => String(auction.creatorId) === subject)
    .map((auction) => ({
      id: `auction-${auction.id}`,
      status: auctionActivityStatus(auction, now),
      titleKey: "bd.act.auction",
      name: auction.title ?? "",
      href: `/auctions/${auction.id}`,
      at: time(auction.createdAt) ?? time(auction.startAt),
    }))
    .filter((activity) => activity.at !== null);
}

function dealActivities(deals) {
  return deals
    .filter((deal) => deal.kind === "auction")
    .map((deal) => ({
      id: deal.id,
      status: "completed",
      titleKey:
        deal.role === "seller" ? "bd.act.auctionSold" : "bd.act.auctionWon",
      name: deal.title,
      href: deal.href,
      at: deal.at,
    }));
}

const handle = (id) => {
  const local = String(id ?? "")
    .split(":")
    .pop()
    .split("@")[0];
  return local || "";
};

function incomingRequests(requests) {
  return requests
    .filter((request) => request.status === REQUEST_STATUS.PENDING)
    .sort((first, second) =>
      String(second.createdAt).localeCompare(String(first.createdAt)),
    )
    .map((request) => ({
      id: request.id,
      listingId: request.listingId ?? "",
      title: request.listingTitle ?? "",
      buyer: handle(request.buyerId),
      quantity: finite(request.quantity),
      unit: request.unit ?? "",
      unitPrice: finite(request.unitPrice),
      createdAt: request.createdAt,
      status: request.status,
    }));
}

const countActiveAuction = (auction, now) =>
  ["live", "ending", "upcoming"].includes(auctionState(auction, now));

function buildDashboardStats({
  subject,
  buyerRequests = [],
  sellerRequests = [],
  listings = [],
  auctions = [],
  availability = {},
  now = Date.now(),
}) {
  const ordersOk = availability.orders !== false;
  const listingsOk = availability.listings !== false;
  const auctionsOk = availability.auctions !== false;

  const buyerDeals = [
    ...orderDeals(buyerRequests, "buyer"),
    ...auctionDeals(auctions, subject).filter((d) => d.role === "buyer"),
  ];
  const sellerDeals = [
    ...orderDeals(sellerRequests, "seller"),
    ...auctionDeals(auctions, subject).filter((d) => d.role === "seller"),
  ];
  const deals = [...buyerDeals, ...sellerDeals];
  const buyerAuctionOrders = buildBuyerAuctionOrders(auctions, subject);
  const orderEvents = [
    ...buyerRequests.map((request) => ({ at: time(request.createdAt) })),
    ...buyerAuctionOrders.map((order) => ({ at: time(order.createdAt) })),
  ];

  const month = monthStart(now);
  const nextMonth = addMonths(month, 1);
  const inMonth = (deal) => within(deal.at, month, nextMonth);
  const myListings = listings.filter((listing) =>
    [listing.sellerId, listing.ownerId].map(String).includes(subject),
  );
  const activeListings = myListings.filter(
    (listing) => (listing.status ?? "active") === "active",
  );
  const myAuctions = auctions.filter(
    (auction) => String(auction.creatorId) === subject,
  );
  const incoming = incomingRequests(sellerRequests);

  const activity = [
    ...requestActivities(buyerRequests, "buyer"),
    ...requestActivities(sellerRequests, "seller"),
    ...listingActivities(myListings),
    ...auctionActivities(auctions, subject, now),
    ...dealActivities(deals),
  ]
    .sort((first, second) => second.at - first.at)
    .slice(0, ACTIVITY_LIMIT)
    .map((item) => ({ ...item, at: iso(item.at) }));

  const buckets = {
    sales: sellerDeals,
    purchases: buyerDeals,
    orders: orderEvents,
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
    buyerAuctionOrders,
    orders: {
      total: buyerRequests.length + buyerAuctionOrders.length,
      completed:
        buyerRequests.filter(
          (request) => request.status === REQUEST_STATUS.PAID,
        ).length +
        buyerAuctionOrders.filter((order) => order.status === "paid").length,
      pending: buyerRequests.filter(
        (request) => request.status === REQUEST_STATUS.PENDING,
      ).length,
    },
    deals: {
      total: deals.length,
      asBuyer: buyerDeals.length,
      asSeller: sellerDeals.length,
    },
    totals: { sales: sum(sellerDeals), purchases: sum(buyerDeals) },
    month: {
      sales: sum(sellerDeals.filter(inMonth)),
      purchases: sum(buyerDeals.filter(inMonth)),
      orders: orderEvents.filter((order) => within(order.at, month, nextMonth))
        .length,
      deals: deals.filter(inMonth).length,
    },
    pendingRequests: incoming.length,
    activeListings: activeListings.length,
    myListings,
    myAuctions,
    activeAuctions: myAuctions.filter((auction) =>
      countActiveAuction(auction, now),
    ).length,
    incoming: incoming.slice(0, INCOMING_LIMIT),
    activity,
    chart: {
      monthly: series(monthBuckets(now), buckets),
      weekly: series(weekBuckets(now), buckets),
    },
  };
}

async function loadGuestDashboardStats(now = Date.now()) {
  const listingsResult = await searchListings({}).catch(() => null);
  const stats = buildDashboardStats({
    subject: "",
    buyerRequests: [],
    sellerRequests: [],
    listings: listingsResult ?? [],
    auctions: [],
    availability: {
      orders: false,
      buyerOrders: false,
      sellerOrders: false,
      listings: Boolean(listingsResult),
      auctions: false,
    },
    now,
  });
  return { ...stats, source: "remote" };
}

function tokenPayload(token) {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function normalizeSsrRole(roles = []) {
  const normalized = (Array.isArray(roles) ? roles : [])
    .map((item) => String(item ?? "").trim().toUpperCase())
    .filter(Boolean);
  if (normalized.some((r) => ["OWNER", "COMPANY_OWNER", "OWNER_COMPANY"].includes(r))) return "COMPANY_OWNER";
  if (normalized.some((r) => ["ADMIN", "COMPANY_ADMIN", "ADMIN_COMPANY"].includes(r))) return "COMPANY_ADMIN";
  if (normalized.some((r) => ["SITE_ADMIN", "PLATFORM_ADMIN", "ADMIN_WEBSITE"].includes(r))) return "PLATFORM_ADMIN";
  if (normalized.some((r) => ["SUPPORT_TEAM", "SUPPORT"].includes(r))) return "SUPPORT";
  if (normalized.includes("SELLER") && normalized.includes("BUYER")) return "SELLER_BUYER";
  if (normalized.includes("BUYER")) return "BUYER";
  if (normalized.includes("DRIVER")) return "DRIVER";
  if (normalized.includes("SELLER")) return "SELLER";
  return "SELLER";
}

async function loadDashboardStats() {
  const store = await cookies();
  const token = store.get("bikia_access_token")?.value ?? "";
  const payload = tokenPayload(token);
  const subject = payload?.userId ?? payload?.sub ?? null;
  const companyId = payload?.companyId ?? null;
  const ssrRole = normalizeSsrRole(payload?.roles);
  if (!subject) {
    return { stats: await loadGuestDashboardStats(), ssrRole };
  }
  const stats = await loadRemoteDashboardStats(subject, Date.now(), {
    authHeader: `Bearer ${token}`,
    companyId,
  });
  return { stats, ssrRole };
}

export default async function Dashboard() {
  const { stats, ssrRole } = await loadDashboardStats();
  return (
    <main>
      <DashboardClient stats={stats} role={ssrRole} profile={null} />
    </main>
  );
}
