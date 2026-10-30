/** Small in-memory sliding-window limiter for the account endpoints. Per server instance only.
 *  With several instances or serverless, back it with a shared store (e.g. Redis) or a gateway. */
const hits = new Map();
let lastSweep = 0;

export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  if (now - lastSweep > 60_000) { // drop stale keys so the map cannot grow without bound
    lastSweep = now;
    for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3_600_000) hits.delete(k);
  }
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000)) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { ok: true };
}

/** Client address; x-forwarded-for is only trustworthy behind a proxy that sets it. */
export function clientIp(req) {
  const xff = req.headers.get('x-forwarded-for');
  return (xff ? xff.split(',')[0].trim() : req.headers.get('x-real-ip')) || 'unknown';
}
