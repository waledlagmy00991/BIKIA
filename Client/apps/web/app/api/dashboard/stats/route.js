import { NextResponse } from 'next/server';
import { bearerAuthHeader, bearerCompanyId, bearerSubject } from '@/lib/auth/server/bearer';
import { loadDashboardStats } from '@/lib/dashboard/stats';

const CACHE_TTL_MS = 30_000;
const cache = new Map();

function cacheKey(subject, companyId, authHeader) {
  return `${subject}|${companyId ?? ''}|${authHeader ?? ''}`;
}

export async function GET(request) {
  const subject = bearerSubject(request);
  if (!subject) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const authHeader = bearerAuthHeader(request);
  const companyId = bearerCompanyId(request);
  const key = cacheKey(subject, companyId, authHeader);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ data: cached.stats });
  }

  try {
    const stats = await loadDashboardStats(subject, Date.now(), {
      authHeader,
      companyId,
    });
    cache.set(key, { stats, expiresAt: Date.now() + CACHE_TTL_MS });
    if (cache.size > 500) {
      const now = Date.now();
      for (const [k, v] of cache) {
        if (v.expiresAt <= now) cache.delete(k);
      }
    }
    return NextResponse.json({ data: stats });
  } catch {
    return NextResponse.json({ error: 'Dashboard stats are unavailable right now.' }, { status: 502 });
  }
}
