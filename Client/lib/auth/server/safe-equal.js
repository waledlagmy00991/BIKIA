import { timingSafeEqual } from 'node:crypto';

/** Constant-time compare, so === cannot leak how much of a secret was guessed right.
 *  timingSafeEqual throws on a length mismatch, so the lengths are checked first. */
export function safeEqual(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
