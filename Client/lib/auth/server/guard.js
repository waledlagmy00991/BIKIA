import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from './session';

/** The signed-in user's session from the cookie, or null. Server-side only. */
export async function getSession() {
  return verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/**
 * Authorization gate for any API route or server action that touches account data.
 * It is enforced on the server, whatever the page shows.
 *
 *   const auth = await requireUser();
 *   if (!auth.ok) return auth.response;
 *   // auth.session is a real, signed-in user
 */
export async function requireUser() {
  const session = await getSession();
  if (!session) return { ok: false, response: NextResponse.json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' }, { status: 401 }) };
  return { ok: true, session };
}
