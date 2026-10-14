import type { LoginInput } from './auth-schema';

export type AuthResult =
  | { ok: true }
  | { ok: false; error: string };

/** client auth */
export async function signIn(input: LoginInput): Promise<AuthResult> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 401) return { ok: false, error: data.error ?? 'Incorrect email or password.' };
    if (res.status === 501) return { ok: false, error: data.error ?? 'Authentication is not configured.' };
    return { ok: false, error: data.error ?? 'Something went wrong. Please try again.' };
  } catch {
    return { ok: false, error: 'Network error. Check your connection and try again.' };
  }
}
