import { createHmac } from 'node:crypto';
import { safeEqual } from './safe-equal';

export const SESSION_COOKIE = 'w2v_session';

function secret() {
  const s = process.env.AUTH_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SESSION_SECRET must be set (>= 32 chars).');
  return s;
}
const sign = (p) => createHmac('sha256', secret()).update(p).digest('base64url');

export function createSessionToken(subject, remember) {
  const exp = Date.now() + (remember ? 30 * 864e5 : 12 * 36e5);
  const payload = Buffer.from(JSON.stringify({ sub: subject, exp })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token) {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  if (!safeEqual(sig, sign(payload))) return null;
  try {
    const { sub, exp, role } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (role === 'guest') return null; // leftover from the removed guest feature
    return typeof exp === 'number' && exp > Date.now() ? { sub } : null;
  } catch { return null; }
}

export function sessionCookieOptions(remember) {
  return {
    httpOnly: true,                                  // hides the cookie from scripts, so an XSS bug cannot steal it
    sameSite: 'lax',                                 // not sent on cross-site POSTs: blocks most CSRF
    secure: process.env.NODE_ENV === 'production',   // HTTPS only in production; plain localhost still works
    path: '/',
    ...(remember ? { maxAge: 30 * 86400 } : {}),     // without maxAge the cookie ends when the browser closes
  };
}
