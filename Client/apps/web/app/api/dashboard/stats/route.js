import { NextResponse } from 'next/server';
import { bearerAuthHeader, bearerCompanyId, bearerSubject } from '@/lib/auth/server/bearer';
import { loadDashboardStats } from '@/lib/dashboard/stats';

export async function GET(request) {
  const subject = bearerSubject(request);
  if (!subject) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  try {
    const stats = await loadDashboardStats(subject, Date.now(), {
      authHeader: bearerAuthHeader(request),
      companyId: bearerCompanyId(request),
    });
    return NextResponse.json({ data: stats });
  } catch {
    return NextResponse.json({ error: 'Dashboard stats are unavailable right now.' }, { status: 502 });
  }
}
