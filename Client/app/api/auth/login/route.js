import { NextResponse } from 'next/server';
import { loginSchema } from '@/lib/auth/auth-schema';
import { verifyCredentials } from '@/lib/auth/server/server-auth';
import { createSessionToken, sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth/server/session';
import { sessionConfigIssue } from '@/lib/auth/server/config';

/**
 * POST /api/auth/login  { email, password, remember }
 * Checks the credentials and, if they are right, starts a session by setting a signed cookie.
 */
export async function POST(req) {
  // Check the shape of the request first; nothing secret is involved yet.
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  // Without a session secret we could not sign the cookie. Say so clearly (config.js decides how much detail to show)
  // instead of failing halfway through.
  const cfg = sessionConfigIssue();
  if (cfg) return NextResponse.json({ error: cfg.error }, { status: cfg.status });

  // The actual password check lives in server-auth.js: the real backend, or the development mock.
  const r = await verifyCredentials(parsed.data);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });

  // "Remember me" makes the cookie last 30 days; otherwise it ends with the browser session.
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(r.subject, parsed.data.remember), sessionCookieOptions(parsed.data.remember));
  return res;
}
