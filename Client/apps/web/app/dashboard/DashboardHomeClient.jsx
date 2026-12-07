'use client';

import { Suspense, useState } from 'react';
import DashboardClient from '@/components/dashboard/DashboardClient';
import { DashboardOverviewSkeleton } from '@/components/dashboard/DashboardSkeletons';
import { getAccessToken } from '@/api/client';

const EMPTY_STATS = {
  availability: {},
  chart: { monthly: [], weekly: [] },
  activity: [],
  incoming: [],
  pendingRequests: 0,
  myListings: [],
  myAuctions: [],
  buyerRequests: [],
  buyerAuctionOrders: [],
  sellerRequests: [],
  sellerAuctions: [],
  orders: { total: 0, completed: 0, pending: 0 },
  deals: { total: 0, asBuyer: 0, asSeller: 0 },
  totals: { sales: 0, purchases: 0 },
  month: { sales: 0, purchases: 0, orders: 0, deals: 0 },
  activeListings: 0,
  activeAuctions: 0,
  settings: {},
};

function tokenPayload(token) {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

function normalizeRole(roles = []) {
  const normalized = (Array.isArray(roles) ? roles : [])
    .map((item) => String(item ?? '').trim().toUpperCase())
    .filter(Boolean);
  if (normalized.some((r) => ['OWNER', 'COMPANY_OWNER', 'OWNER_COMPANY'].includes(r))) return 'COMPANY_OWNER';
  if (normalized.some((r) => ['ADMIN', 'COMPANY_ADMIN', 'ADMIN_COMPANY'].includes(r))) return 'COMPANY_ADMIN';
  if (normalized.some((r) => ['SITE_ADMIN', 'PLATFORM_ADMIN', 'ADMIN_WEBSITE'].includes(r))) return 'PLATFORM_ADMIN';
  if (normalized.some((r) => ['SUPPORT_TEAM', 'SUPPORT'].includes(r))) return 'SUPPORT';
  if (normalized.includes('SELLER') && normalized.includes('BUYER')) return 'SELLER_BUYER';
  if (normalized.includes('BUYER')) return 'BUYER';
  if (normalized.includes('DRIVER')) return 'DRIVER';
  if (normalized.includes('SELLER')) return 'SELLER';
  return 'SELLER';
}

export default function DashboardHomeClient() {
  const [role] = useState(() => {
    const payload = tokenPayload(getAccessToken());
    return normalizeRole(payload?.roles);
  });

  return (
    <Suspense fallback={<DashboardOverviewSkeleton />}>
      <DashboardClient stats={EMPTY_STATS} role={role} profile={null} />
    </Suspense>
  );
}
