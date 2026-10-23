import { timingSafeEqual } from 'node:crypto';

/**
 * Compares two strings in constant time. A normal === can return faster the earlier the strings differ, and that tiny timing
 * difference can leak how much of a secret was guessed right. timingSafeEqual throws when the lengths differ, so we check
 * the length first (a length mismatch is not secret).
 */
export function safeEqual(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
