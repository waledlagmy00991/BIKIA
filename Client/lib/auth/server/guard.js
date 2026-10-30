import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from './session';

/** The signed-in user's session from the cookie, or null. Server-side only. */
export async function getSession() {
  return verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Authorization gate for API routes and server actions on account data; enforced server-side.
 *  Returns { ok, session } or { ok: false, response } — auth.session is a signed-in user. */
export async function requireUser() {
  const session = await getSession();
  if (!session) return { ok: false, response: NextResponse.json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' }, { status: 401 }) };
  return { ok: true, session };
}
