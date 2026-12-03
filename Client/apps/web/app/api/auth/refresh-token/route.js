import { NextResponse } from 'next/server';
import { backendBase } from '@/lib/backend/client';

async function proxyRefresh(request) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json({ message: 'Refresh service unavailable.' }, { status: 501 });
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  let upstream;
  try {
    upstream = await fetch(`${base}/auth/refresh-token`, {
      method: 'GET',
      headers: cookieHeader ? { Cookie: cookieHeader } : {},
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return NextResponse.json({ message: 'Unable to reach refresh service.' }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const res = NextResponse.json(data ?? { message: 'Invalid refresh token' }, { status: upstream.status });
    if (upstream.status === 401) {
      res.cookies.set('bikia_access_token', '', { path: '/', maxAge: 0 });
    }
    return res;
  }

  const accessToken = data?.accessToken ?? data?.data?.accessToken;
  const response = NextResponse.json({ success: true, accessToken }, { status: 200 });
  if (typeof accessToken === 'string' && accessToken) {
    response.cookies.set('bikia_access_token', accessToken, {
      path: '/',
      sameSite: 'lax',
      maxAge: 86400,
      secure: process.env.NODE_ENV === 'production',
    });
  }
  return response;
}

export async function GET(request) {
  return proxyRefresh(request);
}

export async function POST(request) {
  return proxyRefresh(request);
}
