import { NextResponse } from 'next/server';
import { backendBase } from '@/lib/backend/client';

export async function POST(req) {
  const base = backendBase();
  const cookieHeader = req.headers.get('cookie') ?? '';
  if (base && cookieHeader) {
    await fetch(`${base}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {});
  }
  const response = NextResponse.redirect(new URL('/login', req.url), 303);
  response.cookies.set('bikia_access_token', '', { path: '/', maxAge: 0 });
  response.cookies.set('refreshToken', '', { path: '/', maxAge: 0 });
  return response;
}
