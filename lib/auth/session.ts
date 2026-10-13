import { createHmac } from 'node:crypto';
import { safeEqual } from './safe-equal';

export const SESSION_COOKIE = 'w2v_session';

function secret(): string {
  const s = process.env.AUTH_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SESSION_SECRET must be set (>= 32 chars).');
  return s;
}
const sign = (p: string) => createHmac('sha256', secret()).update(p).digest('base64url');

/** signed, expiring session token */
export function createSessionToken(subject: string, remember: boolean): string {
  const exp = Date.now() + (remember ? 30 * 864e5 : 12 * 36e5);
  const payload = Buffer.from(JSON.stringify({ sub: subject, exp })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token?: string): { sub: string } | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  if (!safeEqual(sig, sign(payload))) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof exp === 'number' && exp > Date.now() ? { sub } : null;
  } catch { return null; }
}
