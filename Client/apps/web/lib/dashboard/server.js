import { cookies } from 'next/headers';
import { ABILITIES, abilitiesFor } from '@bikia/authorization/permissions';
import { auctionState } from '@bikia/catalog/auctions';
import { callBackend } from '@/lib/backend/client';
import { ACCESS_COOKIE } from '@/lib/backend/tokens';
import { listSellerAuctions } from '@/lib/auctions/backend';
import { listSellerInspections } from '@/lib/inspections/backend';
import { searchListings } from '@/lib/listings/backend';
import { listSellerRequests } from '@/lib/orders/backend';

function numericValue(value) {
  const number = Number(String(value ?? '').replaceAll(',', ''));
  return Number.isFinite(number) ? number : 0;
}

function normalizeRole(role) {
  const value = String(role ?? '')
    .trim()
    .toUpperCase();
  const aliases = {
    OWNER: 'COMPANY_OWNER',
    OWNER_COMPANY: 'COMPANY_OWNER',
    ADMIN: 'COMPANY_ADMIN',
    ADMIN_COMPANY: 'COMPANY_ADMIN',
  };

  return aliases[value] ?? value;
}

function normalizeListing(listing) {
  return {
    id: String(listing.id),
    title: listing.title ?? '',
    category: listing.category ?? '',
    quantity: numericValue(listing.quantity),
    unit: listing.unit ?? '',
    price: numericValue(listing.price),
    location: listing.location ?? '',
    image: listing.images?.[0] ?? listing.image ?? '',
    status: listing.status ?? 'active',
    createdAt: listing.createdAt ?? null,
  };
}

function normalizeRequest(request, buyerName) {
  return {
    id: String(request.id),
    listingId: String(request.listingId),
    listingTitle: request.listingTitle ?? '',
    buyerId: request.buyerId,
    buyerName,
    quantity: numericValue(request.quantity),
    unit: request.unit ?? '',
    total: request.total == null ? null : numericValue(request.total),
    status: request.status,
    createdAt: request.createdAt ?? null,
    paidAt: request.paidAt ?? null,
  };
}

function normalizeInspection(inspection, listings, auctions) {
  const isAuction = Boolean(inspection.auctionId);
  const targetId = inspection.auctionId ?? inspection.listingId;
  const target = isAuction ? auctions.get(String(targetId)) : listings.get(String(targetId));
  return {
    id: String(inspection.id),
    targetId: String(targetId),
    targetTitle: target?.title ?? '',
    targetType: isAuction ? 'auction' : 'listing',
    targetUrl: isAuction ? `/auctions/${targetId}` : `/listings/${targetId}`,
    fee: numericValue(inspection.fee),
    status: inspection.status,
    requestedAt: inspection.requestedAt ?? null,
    completedAt: inspection.completedAt ?? null,
  };
}

function buildOverview(listings, auctions, requests, inspections) {
  const activeListings = listings.filter((listing) => listing.status === 'active');
  const activeAuctions = auctions.filter(
    (auction) => auction.listingStatus === 'PUBLISHED' && ['upcoming', 'live', 'ending'].includes(auction.status),
  );
  const pendingRequests = requests.filter((request) => request.status === 'pending');
  const paidRequests = requests.filter((request) => request.status === 'paid');
  const activity = [
    ...listings.map((listing) => ({
      id: listing.id,
      kind: 'listing',
      icon: 'listings',
      title: listing.title,
      date: listing.createdAt,
    })),
    ...auctions.map((auction) => ({
      id: auction.id,
      kind: 'auction',
      icon: 'auctions',
      title: auction.title,
      date: auction.createdAt,
    })),
    ...requests.map((request) => ({
      id: request.id,
      kind: 'request',
      icon: 'orders',
      title: request.listingTitle,
      date: request.createdAt,
    })),
    ...inspections.map((inspection) => ({
      id: inspection.id,
      kind: 'inspection',
      icon: 'inspections',
      title: inspection.targetTitle,
      date: inspection.requestedAt,
    })),
  ]
    .filter((event) => event.date)
    .sort((first, second) => second.date.localeCompare(first.date));

  return {
    stats: [
      {
        key: 'listings',
        labelKey: 'dash.stats.activeListings',
        value: activeListings.length,
        icon: 'listings',
      },
      {
        key: 'auctions',
        labelKey: 'dash.stats.activeAuctions',
        value: activeAuctions.length,
        icon: 'auctions',
        tone: 'blue',
      },
      {
        key: 'requests',
        labelKey: 'dash.stats.pendingRequests',
        value: pendingRequests.length,
        icon: 'orders',
        tone: 'amber',
      },
      {
        key: 'sales',
        labelKey: 'dash.stats.paidSales',
        value: paidRequests.length,
        icon: 'sales',
      },
    ],
    activity,
    recent: activity.slice(0, 6),
  };
}

export async function accountProfile(subject) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  const result = await callBackend('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!result || result.status !== 200) return null;
  const user = result.data?.data?.user ?? result.data?.user ?? result.data;
  if (!user || typeof user !== 'object') return null;

  const sourceRoles = Array.isArray(user.roles) ? user.roles : [user.role ?? user.accountType];
  const roles = sourceRoles.map(normalizeRole).filter(Boolean);
  const company = user.company ?? {};
  return {
    id: String(user.id ?? subject),
    email: String(user.email ?? ''),
    name: String(user.name ?? user.fullName ?? ''),
    phone: String(user.phone ?? ''),
    companyName: String(company.name ?? user.companyName ?? ''),
    companyEmail: String(company.email ?? user.companyEmail ?? ''),
    companyPhone: String(company.phone ?? user.companyPhone ?? ''),
    country: String(company.country ?? user.country ?? ''),
    city: String(company.city ?? user.city ?? ''),
    street: String(company.street ?? user.street ?? ''),
    description: String(user.description ?? ''),
    role: roles[0] ?? '',
    roles,
    createdAt: user.createdAt ?? null,
  };
}

export async function getSellerDashboardData(subject) {
  const profile = await accountProfile(subject);
  if (!profile) return null;
  const capabilities = [...abilitiesFor(profile.roles)];
  if (!capabilities.includes(ABILITIES.SELL)) return null;

  const [allListings, auctions, requestResult, rawInspections] = await Promise.all([
    searchListings({}),
    listSellerAuctions(),
    listSellerRequests(subject),
    listSellerInspections(subject),
  ]);

  const catalogue = allListings.map(normalizeListing);
  const listings = catalogue.filter((listing) => {
    const source = allListings.find((candidate) => String(candidate.id) === listing.id);
    return String(source.sellerId ?? source.ownerId ?? '') === String(subject);
  });
  const normalizedAuctions = auctions.map((auction) => ({
    id: String(auction.id),
    title: auction.title ?? '',
    status: auction.listingStatus === 'PUBLISHED' ? auctionState(auction) : 'upcoming',
    listingStatus: auction.listingStatus ?? null,
    currentBid: numericValue(auction.currentBid),
    bidCount: numericValue(auction.bids),
    endAt: auction.endAt ?? null,
    createdAt: auction.createdAt ?? null,
    sellerDecisionStatus: auction.sellerDecision?.status ?? null,
  }));
  const requests = (requestResult.ok ? requestResult.requests : []).map((request) => {
    const buyerName = request.buyerName ?? request.buyer?.name ?? '';
    return normalizeRequest(request, buyerName);
  });
  const listingMap = new Map(catalogue.map((listing) => [listing.id, listing]));
  const auctionMap = new Map(normalizedAuctions.map((auction) => [auction.id, auction]));
  const inspections = rawInspections.map((inspection) => normalizeInspection(inspection, listingMap, auctionMap));

  return {
    user: {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      companyName: profile.companyName,
      companyId: null,
      roles: profile.roles,
      capabilities,
      profile,
    },
    availability: {
      notifications: false,
      messages: false,
      wallet: false,
      companyDetails: false,
      team: false,
      platform: false,
      deliveries: false,
    },
    overview: buildOverview(listings, normalizedAuctions, requests, inspections),
    seller: {
      listings,
      auctions: normalizedAuctions,
      requests,
      inspections,
    },
    catalogue,
  };
}
