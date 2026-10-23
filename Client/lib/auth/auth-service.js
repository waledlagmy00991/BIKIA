

/*
 * Browser-side helpers that call our own API routes. They never throw: every function resolves to { ok: true, ... } on success
 * or { ok: false, error, fields?, code? } on failure, so the forms can show the message without try/catch of their own.
 */

/** Signs in with { email, password, remember }. */
export async function signIn(input) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return { ok: false, error: data.error ?? 'Incorrect email or password.' };
    if (res.status === 501) return { ok: false, error: data.error ?? 'Authentication is not configured.' };
    return { ok: false, error: data.error ?? 'Something went wrong. Please try again.' };
  } catch {
    return { ok: false, error: 'Network error. Check your connection and try again.' };
  }
}

/* ---- account creation and password recovery ---- */

// Sends JSON and normalises every outcome (success, server error, network failure) into the shape described above.
async function post(url, body) {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, ...data };
    return { ok: false, status: res.status, error: data.error ?? 'Something went wrong. Please try again.', fields: data.fields, code: data.code };
  } catch {
    return { ok: false, error: 'Network error. Check your connection and try again.' };
  }
}

/** Creates an account from the seven registration fields. On success `next` says where to go: 'dashboard' or 'verify' (check your email). */
export const registerAccount = (i) => post('/api/auth/register', i);
export const requestPasswordReset = (i) => post('/api/auth/forgot-password', i);
export const resetPassword = (i) => post('/api/auth/reset-password', i);
