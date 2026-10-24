/**
 * Central place that decides whether authentication is usable and what to tell the caller when it is not.
 * Development: the message names the missing setting and how to fix it. Production: the message is generic
 * (no variable names leak to visitors) and the specifics go to the server log instead.
 */
const isProd = () => process.env.NODE_ENV === 'production';

function issue(status, what, devHint, prodLog) {
  console.error(`[auth] ${prodLog}`);
  return { status, error: isProd() ? `${what} is temporarily unavailable. Please try again later.` : devHint };
}

/** the session cookie can only be signed with a real secret; every flow that starts a session needs it */
export function sessionConfigIssue() {
  const s = process.env.AUTH_SESSION_SECRET;
  if (s && s.length >= 32) return null;
  return issue(501, 'Sign-in', 'Setup needed: AUTH_SESSION_SECRET is missing or shorter than 32 characters. Run "npm run dev" (it creates .env.development.local) or see README.', 'AUTH_SESSION_SECRET is missing or shorter than 32 characters.');
}

/** login needs a credential source: a real backend, or the explicitly enabled development mock */
export function loginConfigIssue() {
  const secret = sessionConfigIssue();
  if (secret) return secret;
  if (process.env.AUTH_BACKEND_URL) return null;
  if (!isProd() && process.env.AUTH_DEV_MOCK === 'true') return null;
  if (isProd() && process.env.AUTH_DEV_MOCK === 'true') console.error('[auth] AUTH_DEV_MOCK is ignored in production. Set AUTH_BACKEND_URL.');
  return issue(501, 'Sign-in', 'Setup needed: set AUTH_BACKEND_URL, or run "npm run dev" for the local dev backend (see README).', 'Neither AUTH_BACKEND_URL nor (in development) AUTH_DEV_MOCK=true is set, so no credential source exists.');
}

/** an optional endpoint (register / reset) that was not configured */
export function endpointConfigIssue(what, env) {
  return issue(501, what, `${what} isn't set up: ${env} is missing. Run "npm run dev" for the local dev backend (see README).`, `${what} requested but ${env} is not set.`);
}

/** the backend is configured but did not answer */
export function backendDownIssue(what) {
  return issue(502, what, `${what} can't reach the auth backend. Start it with "npm run dev" (see README).`, `${what}: the auth backend did not respond (check the AUTH_*_URL settings).`);
}
