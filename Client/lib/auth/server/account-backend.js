
import { backendDownIssue, endpointConfigIssue } from './config';

/**
 * Server-side account operations. Like login (AUTH_BACKEND_URL), the app does not own the user table:
 * it validates, rate-limits and forwards to the real backend, which hashes passwords, stores users,
 * issues single-use reset tokens and sends the e-mail. If an endpoint is not configured the operation
 * fails honestly (501) instead of pretending to succeed. See README for the exact contract.
 */

const NOT_CONFIGURED = (what, env) => ({ ok: false, status: 501, error: endpointConfigIssue(what, env).error });
const unavailable = (what) => ({ ok: false, status: 502, error: backendDownIssue(what).error });

async function post(url, body) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, data: data && typeof data === 'object' ? data : {} };
  } catch { return null; }
}

/** backend-supplied message, only if it is short plain text */
const message = (d, fallback) =>
  typeof d.error === 'string' && d.error.length > 0 && d.error.length <= 200 ? d.error : fallback;

/* ---- create account ---- */

export async function registerAccount(data) {
  const url = process.env.AUTH_REGISTER_URL;
  if (!url) return NOT_CONFIGURED('Account creation', 'AUTH_REGISTER_URL');
  // Contract: the backend receives the account and company details together with the credentials.
  // `password`/`confirmPassword` are dropped (the backend never needs the confirmation); phones are already normalised (+<digits>).
  const { confirmPassword, ...payload } = data;
  const r = await post(url, payload);
  if (!r) return unavailable('Account creation');
  if (r.status === 201) return { ok: true, kind: 'created', subject: typeof r.data.subject === 'string' && r.data.subject ? r.data.subject : email };
  if (r.status === 202) return { ok: true, kind: 'verify' }; // account exists but e-mail verification is required first
  if (r.status === 409) return { ok: false, status: 409, field: 'email', error: 'An account with this email already exists. Try signing in instead.' };
  if (r.status === 400 || r.status === 422) return { ok: false, status: 422, error: message(r.data, 'Please check the details you entered and try again.') };
  if (r.status === 429) return { ok: false, status: 429, error: 'Too many attempts. Please wait a moment and try again.' };
  return { ok: false, status: 502, error: 'The service is temporarily unavailable. Please try again shortly.' };
}

/* ---- request a reset link ---- */

/** Success is identical whether or not the address is registered, so the response cannot be used to probe for accounts. */
export async function requestPasswordReset(email, resetUrlBase) {
  const url = process.env.AUTH_PASSWORD_RESET_REQUEST_URL;
  if (!url) return NOT_CONFIGURED('Password reset', 'AUTH_PASSWORD_RESET_REQUEST_URL');
  const r = await post(url, { email, resetUrlBase });
  if (!r) return unavailable('Password reset');
  if ((r.status >= 200 && r.status < 300) || r.status === 404 || r.status === 429) return { ok: true };
  return { ok: false, status: 502, error: 'The service is temporarily unavailable. Please try again shortly.' };
}

/* ---- set the new password ---- */

export async function confirmPasswordReset(token, password) {
  const url = process.env.AUTH_PASSWORD_RESET_CONFIRM_URL;
  if (!url) return NOT_CONFIGURED('Password reset', 'AUTH_PASSWORD_RESET_CONFIRM_URL');
  const r = await post(url, { token, password });
  if (!r) return unavailable('Password reset');
  if (r.status === 200 || r.status === 204) return { ok: true };
  if (r.status === 400 || r.status === 404 || r.status === 410) {
    return { ok: false, status: 400, code: 'INVALID_TOKEN', error: 'This reset link is invalid or has expired. Please request a new one.' };
  }
  if (r.status === 422) return { ok: false, status: 422, field: 'password', error: message(r.data, 'That password is not acceptable. Please choose a different one.') };
  if (r.status === 429) return { ok: false, status: 429, error: 'Too many attempts. Please wait a moment and try again.' };
  return { ok: false, status: 502, error: 'The service is temporarily unavailable. Please try again shortly.' };
}
