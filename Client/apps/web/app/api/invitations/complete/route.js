import { NextResponse } from 'next/server';
import { backendBase, backendMessage } from '@/lib/backend/client';

export async function POST(request) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json({ message: 'Invitation service is not configured.' }, { status: 501 });
  }
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ message: 'Invalid request payload.' }, { status: 400 });
  }

  let upstream;
  try {
    upstream = await fetch(`${base}/invitations/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json({ message: 'Unable to reach invitation service.' }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = backendMessage(data, 'Could not complete invitation.');
    return NextResponse.json({ message }, { status: upstream.status });
  }

  const response = NextResponse.json(data, { status: upstream.status });
  const setCookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie()
    : [];
  setCookies.forEach((cookie) => response.headers.append('set-cookie', cookie));

  const token = data?.data?.accessToken;
  if (typeof token === 'string' && token) {
    response.cookies.set('bikia_access_token', token, {
      path: '/',
      sameSite: 'lax',
      maxAge: 86400,
      secure: process.env.NODE_ENV === 'production',
    });
  }
  return response;
}
