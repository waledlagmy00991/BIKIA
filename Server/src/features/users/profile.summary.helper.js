import { prisma } from "../../config/db.js";

const REVENUE_ORDER_STATUSES = ["COMPLETED", "ESCROW"];

const toDayKey = (dateValue) => {
  if (!dateValue) return null;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

/**
 * Aggregate daily activity counts from timestamp arrays into sorted { date, count } entries.
 */
export const buildActivityHeatmap = (dateSources = []) => {
  const counts = new Map();
  for (const dt of dateSources) {
    const key = toDayKey(dt);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
};

export const serializeListingItem = (l) => ({
  id: l.id,
  title: l.title,
  description: l.description ?? null,
  price: l.price?.toString?.() ?? l.price,
  unit: l.unit ?? null,
  quantity: l.availableQuantity?.toString?.() ?? l.totalQuantity?.toString?.() ?? null,
  status: l.status,
  salesMethod: l.salesMethod ?? "FIXED_PRICE",
  categoryName: l.category?.name ?? null,
  createdAt: l.createdAt,
  image: l.media?.[0]?.url ?? null,
  auction: l.auction
    ? {
        id: l.auction.id,
        status: l.auction.status,
        startingPrice: l.auction.startingPrice?.toString?.() ?? l.auction.startingPrice,
        highestBid: l.auction.bids?.[0]?.amount?.toString?.() ?? null,
        endsAt: l.auction.endsAt ?? null,
      }
    : null,
});

export const serializeAuctionItem = (a) => ({
  id: a.id,
  listingId: a.listing?.id ?? a.listingId,
  title: a.listing?.title ?? "Auction",
  unit: a.listing?.unit ?? null,
  quantity: a.listing?.availableQuantity?.toString?.() ?? null,
  status: a.status,
  startingPrice: a.startingPrice?.toString?.() ?? a.startingPrice,
  highestBid: a.bids?.[0]?.amount?.toString?.() ?? null,
  bidsCount: a._count?.bids ?? 0,
  startsAt: a.startsAt ?? null,
  endsAt: a.endsAt ?? null,
  createdAt: a.createdAt,
  image: a.listing?.media?.[0]?.url ?? null,
});

export const serializePurchaseItem = (o) => ({
  id: o.id,
  listingId: o.listing?.id ?? o.listingId,
  title: o.listing?.title ?? "Listing Order",
  unit: o.listing?.unit ?? null,
  quantity: o.quantity?.toString?.() ?? o.quantity,
  amount: o.amount?.toString?.() ?? o.amount,
  status: o.status,
  createdAt: o.createdAt,
  image: o.listing?.media?.[0]?.url ?? null,
});

export const serializeTeamMember = (m) => ({
  id: m.id,
  name: m.name,
  email: m.email ?? null,
  avatarUrl: m.avatarUrl ?? null,
  roles: (m.roles ?? []).map((r) => r.name),
  listingsCount: m._count?.createdListings ?? 0,
  createdAt: m.createdAt,
});

/**
 * Load rich profile metrics, listings, auctions, recent purchases, team roles, and heatmap for a user.
 */
export async function loadUserProfileSummary({
  userId,
  companyId,
  roles = [],
  includeCompanySales = false,
  includeTeam = false,
  includeEmailInTeam = false,
  publishedOnly = false,
}) {
  const twoYearsAgo = new Date();
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);

  const listingStatusFilter = publishedOnly ? { status: "PUBLISHED" } : { status: { not: "ARCHIVED" } };
  const isOwnerOrSeller = roles.includes("OWNER") || roles.includes("SELLER") || roles.includes("ADMIN");

  const [
    listings,
    listingsCount,
    companyAuctions,
    participatedBids,
    buyerOrders,
    buyerOrdersAgg,
    sellerOrdersAgg,
    completedOrdersAgg,
    teamMembers,
    listingDates,
    bidDates,
    requestDates,
    buyerOrderDates,
  ] = await Promise.all([
    prisma.listing.findMany({
      where: {
        createdById: userId,
        ...(companyId ? { companyId } : {}),
        ...listingStatusFilter,
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        title: true,
        description: true,
        price: true,
        unit: true,
        availableQuantity: true,
        totalQuantity: true,
        status: true,
        salesMethod: true,
        createdAt: true,
        category: { select: { name: true } },
        media: {
          where: { type: "IMAGE" },
          orderBy: { displayOrder: "asc" },
          take: 1,
          select: { url: true },
        },
        auction: {
          select: {
            id: true,
            status: true,
            startingPrice: true,
            endsAt: true,
            bids: {
              orderBy: { amount: "desc" },
              take: 1,
              select: { amount: true },
            },
          },
        },
      },
    }),
    prisma.listing.count({
      where: {
        createdById: userId,
        ...(companyId ? { companyId } : {}),
        ...listingStatusFilter,
      },
    }),
    prisma.auction.findMany({
      where: {
        listing: {
          createdById: userId,
          ...(companyId ? { companyId } : {}),
          ...(publishedOnly ? { status: "PUBLISHED" } : {}),
        },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        listingId: true,
        startingPrice: true,
        status: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        listing: {
          select: {
            id: true,
            title: true,
            unit: true,
            availableQuantity: true,
            media: {
              where: { type: "IMAGE" },
              orderBy: { displayOrder: "asc" },
              take: 1,
              select: { url: true },
            },
          },
        },
        bids: {
          orderBy: { amount: "desc" },
          take: 1,
          select: { amount: true },
        },
        _count: { select: { bids: true } },
      },
    }),
    prisma.bid.findMany({
      where: { userId, ...(companyId ? { auction: { listing: { companyId } } } : {}) },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        createdAt: true,
        auction: {
          select: {
            id: true,
            listingId: true,
            startingPrice: true,
            status: true,
            startsAt: true,
            endsAt: true,
            createdAt: true,
            listing: {
              select: {
                id: true,
                title: true,
                unit: true,
                availableQuantity: true,
                media: {
                  where: { type: "IMAGE" },
                  orderBy: { displayOrder: "asc" },
                  take: 1,
                  select: { url: true },
                },
              },
            },
            bids: {
              orderBy: { amount: "desc" },
              take: 1,
              select: { amount: true },
            },
            _count: { select: { bids: true } },
          },
        },
      },
    }),
    prisma.order.findMany({
      where: {
        OR: [
          ...(companyId ? [{ buyerUserId: userId, buyerCompanyId: companyId }] : [{ buyerUserId: userId }]),
          ...(companyId && roles.some((r) => ["OWNER", "ADMIN", "BUYER"].includes(r))
            ? [{ buyerCompanyId: companyId }]
            : []),
        ],
        status: { not: "CANCELLED" },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        listingId: true,
        quantity: true,
        amount: true,
        status: true,
        createdAt: true,
        listing: {
          select: {
            id: true,
            title: true,
            unit: true,
            media: {
              where: { type: "IMAGE" },
              orderBy: { displayOrder: "asc" },
              take: 1,
              select: { url: true },
            },
          },
        },
      },
    }),
    prisma.order.aggregate({
      where: {
        buyerUserId: userId,
        ...(companyId ? { buyerCompanyId: companyId } : {}),
        status: { in: REVENUE_ORDER_STATUSES },
      },
      _count: { id: true },
      _sum: { amount: true },
    }),
    includeCompanySales && companyId && isOwnerOrSeller
      ? prisma.order.aggregate({
          where: {
            sellerCompanyId: companyId,
            status: { in: REVENUE_ORDER_STATUSES },
          },
          _count: { id: true },
          _sum: { amount: true },
        })
      : Promise.resolve({ _count: { id: 0 }, _sum: { amount: null } }),
    includeCompanySales && companyId && isOwnerOrSeller
      ? prisma.order.aggregate({
          where: {
            sellerCompanyId: companyId,
            status: "COMPLETED",
          },
          _count: { id: true },
          _sum: { amount: true },
        })
      : Promise.resolve({ _count: { id: 0 }, _sum: { amount: null } }),
    includeTeam && companyId
      ? prisma.user.findMany({
          where: {
            companyId,
            status: { not: "INACTIVE" },
          },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            ...(includeEmailInTeam ? { email: true } : {}),
            avatarUrl: true,
            createdAt: true,
            roles: { select: { name: true } },
            _count: { select: { createdListings: true } },
          },
        })
      : Promise.resolve([]),
    prisma.listing.findMany({
      where: { createdById: userId, ...(companyId ? { companyId } : {}), createdAt: { gte: twoYearsAgo } },
      select: { createdAt: true },
    }),
    prisma.bid.findMany({
      where: { userId, ...(companyId ? { auction: { listing: { companyId } } } : {}), createdAt: { gte: twoYearsAgo } },
      select: { createdAt: true },
    }),
    prisma.purchaseRequest.findMany({
      where: { buyerUserId: userId, ...(companyId ? { buyerCompanyId: companyId } : {}), createdAt: { gte: twoYearsAgo } },
      select: { createdAt: true },
    }),
    prisma.order.findMany({
      where: { buyerUserId: userId, ...(companyId ? { buyerCompanyId: companyId } : {}), createdAt: { gte: twoYearsAgo } },
      select: { createdAt: true },
    }),
  ]);

  const auctionMap = new Map();
  for (const a of companyAuctions) {
    auctionMap.set(a.id, serializeAuctionItem(a));
  }
  for (const b of participatedBids) {
    if (b.auction && !auctionMap.has(b.auction.id)) {
      auctionMap.set(b.auction.id, serializeAuctionItem(b.auction));
    }
  }
  const auctions = Array.from(auctionMap.values()).slice(0, 12);

  const activityDates = [
    ...listingDates.map((x) => x.createdAt),
    ...bidDates.map((x) => x.createdAt),
    ...requestDates.map((x) => x.createdAt),
    ...buyerOrderDates.map((x) => x.createdAt),
  ];

  return {
    stats: {
      listingsCount,
      auctionsCount: auctionMap.size,
      bidsCount: participatedBids.length,
      purchasesCount: buyerOrders.length,
      totalSpent: buyerOrdersAgg._sum?.amount?.toString?.() ?? "0",
      completedSalesCount: sellerOrdersAgg._count?.id ?? 0,
      totalRevenue: sellerOrdersAgg._sum?.amount?.toString?.() ?? "0",
      completedDealsCount: completedOrdersAgg._count?.id ?? 0,
      completedRevenue: completedOrdersAgg._sum?.amount?.toString?.() ?? "0",
    },
    listings: listings.map(serializeListingItem),
    auctions,
    recentPurchases: buyerOrders.map(serializePurchaseItem),
    teamMembers: teamMembers.map(serializeTeamMember),
    activityHeatmap: buildActivityHeatmap(activityDates),
  };
}
