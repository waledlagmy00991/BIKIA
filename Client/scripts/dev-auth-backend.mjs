#!/usr/bin/env node
/**
 * REFERENCE / DEV-ONLY auth backend that implements the contract the app expects (see README).
 * - In-memory users (lost on restart). Passwords hashed with scrypt + per-user salt. Never stored in plain text.
 * - Reset tokens: 32 random bytes, only the SHA-256 is stored, single use, expire after RESET_TTL_MS (default 60 min).
 * - There is NO mail provider here: the "e-mail" is printed to this console and exposed at GET /__outbox
 *   so the flow can be exercised locally. A production backend must send the link through a real mail service.
 *
 *   node scripts/dev-auth-backend.mjs            # listens on 127.0.0.1:4100 (local only)
 *   Normally started for you by `npm run dev`. It refuses to run with NODE_ENV=production.
 */
import http from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

if (process.env.NODE_ENV === 'production') { console.error('dev-auth-backend is development-only and refuses to run with NODE_ENV=production.'); process.exit(1); }
const PORT = Number(process.env.PORT || 4100);
const TTL = Number(process.env.RESET_TTL_MS || 60 * 60_000);
const users = new Map();   // email(lowercase) -> { id, hash }
const tokens = new Map();  // sha256(token) -> { email, exp }
const outbox = [];
// optional demo account so the sign-in form's placeholder credentials work out of the box

const hash = (pw) => { const salt = randomBytes(16); return `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`; };
const verify = (pw, stored) => { const [s, h] = stored.split(':'); const a = scryptSync(pw, Buffer.from(s, 'hex'), 64), b = Buffer.from(h, 'hex'); return a.length === b.length && timingSafeEqual(a, b); };
if (process.env.DEV_SEED_EMAIL && process.env.DEV_SEED_PASSWORD) users.set(process.env.DEV_SEED_EMAIL.toLowerCase(), { id: `dev:${process.env.DEV_SEED_EMAIL}`, hash: hash(process.env.DEV_SEED_PASSWORD) });
const sha = (t) => createHash('sha256').update(t).digest('hex');
const weak = (p) => typeof p !== 'string' || p.length < 8 || !/\p{L}/u.test(p) || !/\p{N}/u.test(p);

const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body ?? {})); };
const body = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => { try { ok(JSON.parse(d)); } catch { ok({}); } }); });

http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/__outbox') return send(res, 200, outbox);
  // dev-only: the stored profiles (never the password hashes), so tests can confirm the registration data really arrived
  if (req.method === 'GET' && url === '/__users') return send(res, 200, [...users].map(([e, u]) => ({ email: e, ...u.profile })));
  if (req.method !== 'POST') return send(res, 404);
  const b = await body(req);
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';

  if (url === '/login') {
    const u = users.get(email);
    return u && typeof b.password === 'string' && verify(b.password, u.hash) ? send(res, 200, { subject: u.id }) : send(res, 401);
  }
  if (url === '/register') {
    const text = (v) => (typeof v === 'string' ? v.trim() : '');
    const intlPhone = /^\+[1-9]\d{7,14}$/;
    const profile = {
      firstName: text(b.firstName), lastName: text(b.lastName), accountType: text(b.accountType), phone: text(b.phone),
      companyName: text(b.companyName), companyEmail: text(b.companyEmail), companyPhone: text(b.companyPhone),
      country: text(b.country), city: text(b.city), street: text(b.street), description: text(b.description),
    };
    if (!email) return send(res, 422, { error: 'Email is required.' });
    if (!profile.firstName || !profile.lastName) return send(res, 422, { error: 'First name and last name are required.' });
    if (profile.accountType !== 'buyer' && profile.accountType !== 'seller') return send(res, 422, { error: 'Choose whether you are buyer or seller.' });
    if (!intlPhone.test(profile.phone)) return send(res, 422, { error: 'A phone number in international format (+<country code><number>) is required.' });
    if (!profile.companyName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profile.companyEmail) || !intlPhone.test(profile.companyPhone) || !profile.country || !profile.city) {
      return send(res, 422, { error: 'Company name, a valid company email, a company phone and the country/city are required.' });
    }
    if (weak(b.password)) return send(res, 422, { error: 'Password does not meet the requirements.' });
    if (users.has(email)) return send(res, 409);
    const id = `user:${randomBytes(6).toString('hex')}`;
    users.set(email, { id, hash: hash(b.password), profile });
    return send(res, 201, { subject: id });
  }
  if (url === '/password-reset/request') {
    if (users.has(email) && typeof b.resetUrlBase === 'string') {
      const token = randomBytes(32).toString('base64url');
      tokens.set(sha(token), { email, exp: Date.now() + TTL });
      const link = `${b.resetUrlBase}?token=${token}`;
      outbox.push({ to: email, link, at: new Date().toISOString() });
      console.log(`[dev-mail] to=${email} link=${link}`);
    }
    return send(res, 202); // same answer whether or not the account exists
  }
  if (url === '/password-reset/confirm') {
    const rec = typeof b.token === 'string' ? tokens.get(sha(b.token)) : undefined;
    if (!rec || rec.exp < Date.now()) { if (rec) tokens.delete(sha(b.token)); return send(res, 410); }
    if (weak(b.password)) return send(res, 422, { error: 'Password does not meet the requirements.' });
    users.get(rec.email).hash = hash(b.password);
    for (const [k, v] of tokens) if (v.email === rec.email) tokens.delete(k); // single use; also burns any other outstanding links
    return send(res, 200);
  }
  send(res, 404);
}).listen(PORT, '127.0.0.1', () => console.log(`dev auth backend on 127.0.0.1:${PORT} (reset token TTL ${TTL} ms)`));
