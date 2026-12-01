const isProd = () => process.env.NODE_ENV === 'production';

function issue(status, what, devHint, prodLog) {
  console.error(`[auth] ${prodLog}`);
  return { status, error: isProd() ? `${what} is temporarily unavailable. Please try again later.` : devHint };
}

export function sessionConfigIssue() {
  const secretValue = process.env.AUTH_SESSION_SECRET;
  if (secretValue && secretValue.length >= 32) return null;
  return issue(
    501,
    'Sign-in',
    'Setup needed: AUTH_SESSION_SECRET is missing or shorter than 32 characters. Run "npm run dev" (it creates .env.development.local) or see README.',
    'AUTH_SESSION_SECRET is missing or shorter than 32 characters.',
  );
}

export function backendConfigIssue(what) {
  if (process.env.BACKEND_API_URL?.trim()) return null;
  return issue(
    501,
    what,
    `${what} isn't set up: BACKEND_API_URL is missing (for example http://localhost:3000/api). See README.`,
    `${what} requested but BACKEND_API_URL is not set.`,
  );
}

export function loginConfigIssue() {
  return sessionConfigIssue() ?? backendConfigIssue('Sign-in');
}

export function backendDownIssue(what) {
  return issue(
    502,
    what,
    `${what} can't reach the backend. Check that it is running and that BACKEND_API_URL is correct (see README).`,
    `${what}: the backend did not respond (check BACKEND_API_URL).`,
  );
}
