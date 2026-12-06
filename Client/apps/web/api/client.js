const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'bikia_access_token';
let refreshInFlight = null;

function decodeTokenExp(token) {
  try {
    const part = token?.split('.')?.[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token, skewMs = 15_000) {
  if (!token) return true;
  const expMs = decodeTokenExp(token);
  if (expMs === null) return false;
  return expMs <= Date.now() + skewMs;
}

export function getAccessToken() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeAccessCookie(token) {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  const value = token ? encodeURIComponent(token) : '';
  const age = token ? '; Max-Age=86400' : '; Max-Age=0';
  document.cookie = `${TOKEN_STORAGE_KEY}=${value}; Path=/; SameSite=Lax${age}${secure}`;
}

export function setAccessToken(token) {
  if (typeof window === 'undefined') return;
  try {
    const previous = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    writeAccessCookie(token);
    if (previous !== (token ?? null)) {
      window.dispatchEvent(new Event('bikia-auth-change'));
    }
  } catch {}
}

export function clearAccessToken() {
  setAccessToken(null);
}

export async function refreshAccessToken() {
  if (typeof window === 'undefined') return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const endpoints = ['/api/auth/refresh-token', `${API_BASE_URL}/auth/refresh-token`];
    let rejected = false;
    let transientFailure = false;
    for (const url of endpoints) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) rejected = true;
          else transientFailure = true;
          continue;
        }
        const payload = await response.json().catch(() => ({}));
        const newToken = payload?.accessToken ?? payload?.data?.accessToken;
        if (typeof newToken === 'string' && newToken) {
          setAccessToken(newToken);
          return newToken;
        }
      } catch {
        transientFailure = true;
      }
    }
    if (rejected && !transientFailure) clearAccessToken();
    return null;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function ensureAccessToken() {
  const token = getAccessToken();
  if (token && !isTokenExpired(token)) return token;
  return refreshAccessToken();
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, auth = true, retry = true, signal } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  let token = auth ? getAccessToken() : null;
  if (auth && (!token || isTokenExpired(token))) {
    token = await refreshAccessToken();
  }
  const sameOrigin = typeof path === 'string' && path.startsWith('/api/');

  const finalHeaders = {
    ...(!isFormData && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  const response = await fetch(sameOrigin ? path : `${API_BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    credentials: 'include',
    signal: signal ?? null,
  });

  if (response.status === 401 && auth && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest(path, { ...options, retry: false });
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.message || data?.error || 'Request failed');
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function getBlob(path, options = {}) {
  const { auth = true, retried = false, signal } = options;
  let token = auth ? getAccessToken() : null;
  if (auth && (!token || isTokenExpired(token))) {
    token = await refreshAccessToken();
  }
  const sameOrigin = typeof path === 'string' && path.startsWith('/api/');
  const response = await fetch(sameOrigin ? path : `${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
    signal: signal ?? null,
  });
  if (response.status === 401 && auth && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return getBlob(path, { ...options, retried: true });
  }
  if (!response.ok) {
    const error = new Error('Request failed');
    error.status = response.status;
    throw error;
  }
  return {
    blob: await response.blob(),
    contentType: response.headers.get('content-type'),
    contentDisposition: response.headers.get('content-disposition'),
  };
}

export const get = (path, options) => apiRequest(path, { ...options, method: 'GET' });
export const post = (path, body, options) => apiRequest(path, { ...options, method: 'POST', body });
export const patch = (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body });
export const del = (path, options) => apiRequest(path, { ...options, method: 'DELETE' });
