export function backendBase() {
  const value = (process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3000/api')
    .trim()
    .replace(/\/+$/, '');
  return value || null;
}

export async function callBackend(path, options = {}) {
  const base = backendBase();
  if (!base) return null;
  const { method = 'GET', json, body, headers = {}, query, timeout = 10_000 } = options;
  const url = new URL(`${base}${path}`);
  Object.entries(query ?? {}).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const finalHeaders = { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers };
  try {
    const response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: json !== undefined ? JSON.stringify(json) : isForm ? body : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data: data && typeof data === 'object' ? data : {} };
  } catch {
    return null;
  }
}

export function backendMessage(data, fallback) {
  const text = data?.message;
  return typeof text === 'string' && text.length > 0 && text.length <= 200 ? text : fallback;
}
