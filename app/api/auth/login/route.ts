import { NextResponse } from 'next/server';
import { loginSchema } from '@/lib/auth/auth-schema';
import { verifyCredentials } from '@/lib/auth/server-auth';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const r = await verifyCredentials(parsed.data);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(r.subject, parsed.data.remember), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/',
    ...(parsed.data.remember ? { maxAge: 30 * 86400 } : {}),
  });
  return res;
}
