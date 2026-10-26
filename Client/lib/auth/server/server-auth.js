import { safeEqual } from './safe-equal';
import { backendDownIssue, loginConfigIssue } from './config';

/** Checks an email and password: { ok: true, subject } or { ok: false, status, error }. Uses
 *  AUTH_BACKEND_URL, then the dev mock (never in production); else "not set up". */
export async function verifyCredentials({ email, password }) {
  const cfg = loginConfigIssue();
  if (cfg) return { ok: false, status: 501, error: cfg.error };

  const backend = process.env.AUTH_BACKEND_URL;
  if (backend) {
    try {
      const r = await fetch(backend, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        cache: 'no-store', // never reuse a cached answer for a login
      });
      // "Unknown user" and "wrong password" get one message, so the form cannot probe for accounts.
      if (r.status === 401 || r.status === 403) return { ok: false, status: 401, error: 'Incorrect email or password.' };
      if (!r.ok) return { ok: false, status: 502, error: 'Authentication service unavailable.' };
      const data = await r.json();
      return { ok: true, subject: data.subject ?? email };
    } catch {
      return { ok: false, status: 502, error: backendDownIssue('Sign-in').error };
    }
  }

  if (process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_MOCK === 'true') {
    // Development convenience only, not real security. It is skipped entirely in production.
    const e = process.env.AUTH_DEV_MOCK_EMAIL, p = process.env.AUTH_DEV_MOCK_PASSWORD;
    await new Promise((r) => setTimeout(r, 900)); // a short pause so the "Signing in..." state is visible while developing
    if (e && p && safeEqual(email.toLowerCase(), e.toLowerCase()) && safeEqual(password, p)) return { ok: true, subject: `dev:${e}` };
    return { ok: false, status: 401, error: 'Incorrect email or password.' };
  }
  return { ok: false, status: 501, error: loginConfigIssue()?.error ?? 'Sign-in is temporarily unavailable.' };
}
