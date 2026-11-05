import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from './session';

/** The signed-in user's session from the cookie, or null. Server-side only. */
export async function getSession() {
  return verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}
