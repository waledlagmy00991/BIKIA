import { timingSafeEqual } from 'node:crypto';

/** Compares two strings in constant time: === can leak how much of a secret was guessed right.
 *  timingSafeEqual throws on a length mismatch, so lengths are compared first (not secret). */
export function safeEqual(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
