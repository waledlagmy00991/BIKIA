import { createHmac } from 'node:crypto';
import { safeEqual } from './safe-equal';

// Name of the cookie that carries the session.
export const SESSION_COOKIE = 'w2v_session';

// The secret that signs session tokens. If it is missing we throw rather than fall back to something guessable:
// better a loud failure than a session anyone could forge.
function secret() {
  const s = process.env.AUTH_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SESSION_SECRET must be set (>= 32 chars).');
  return s;
}
const sign = (p) => createHmac('sha256', secret()).update(p).digest('base64url');

/**
 * Builds the session token: "<payload>.<signature>". The payload says who the session is for and when it expires; the signature
 * is an HMAC of the payload, so the browser can carry the token around but cannot change it without us noticing.
 * Sessions last 12 hours, or 30 days when the person ticked "Remember me".
 */
export function createSessionToken(subject, remember) {
  const exp = Date.now() + (remember ? 30 * 864e5 : 12 * 36e5);
  const payload = Buffer.from(JSON.stringify({ sub: subject, exp })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Returns { sub } for a valid, unexpired token, or null for anything else (missing, tampered with, expired). */
export function verifySessionToken(token) {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  // Recompute the signature and compare. Constant-time, so response timing reveals nothing about the real signature.
  if (!safeEqual(sig, sign(payload))) return null;
  try {
    const { sub, exp, role } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    // guest sessions no longer exist: a leftover cookie from the old guest feature must not count as signed in
    if (role === 'guest') return null;
    return typeof exp === 'number' && exp > Date.now() ? { sub } : null;
  } catch { return null; }
}

/** Cookie settings shared by every route that starts a session. */
export function sessionCookieOptions(remember) {
  return {
    httpOnly: true,                                  // page scripts can never read the cookie (limits the damage of an XSS bug)
    sameSite: 'lax',                                 // not sent on cross-site POSTs, which blocks most CSRF attacks
    secure: process.env.NODE_ENV === 'production',   // HTTPS only in production (plain http://localhost still works in development)
    path: '/',
    ...(remember ? { maxAge: 30 * 86400 } : {}),     // no maxAge = a session cookie that ends when the browser closes
  };
}
