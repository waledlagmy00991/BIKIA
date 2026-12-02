const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'bikia_access_token';

export function getAccessToken() {
  // cause Next.js ==> first render server and LocalStorage only exist in browser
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
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    writeAccessCookie(token);
    // send event to Navbar ==> to change navbar if user signin
    window.dispatchEvent(new Event('bikia-auth-change'));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearAccessToken() {
  setAccessToken(null);
}

async function tryRefreshToken() {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => ({}));
    const newToken = payload?.accessToken ?? payload?.data?.accessToken;
    if (typeof newToken === 'string' && newToken) {
      setAccessToken(newToken);
      return newToken;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, auth = true, retry = true, signal } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const token = auth ? getAccessToken() : null;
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
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return apiRequest(path, { ...options, retry: false });
    }
    clearAccessToken();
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

export const get = (path, options) => apiRequest(path, { ...options, method: 'GET' });
export const post = (path, body, options) => apiRequest(path, { ...options, method: 'POST', body });
export const patch = (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body });
export const del = (path, options) => apiRequest(path, { ...options, method: 'DELETE' });
