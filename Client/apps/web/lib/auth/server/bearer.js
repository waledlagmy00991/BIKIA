export function bearerToken(request) {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function bearerAuthHeader(request) {
  const token = bearerToken(request);
  return token ? `Bearer ${token}` : null;
}

export function bearerPayload(request) {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function bearerSubject(request) {
  const payload = bearerPayload(request);
  const id = payload?.userId ?? payload?.sub;
  return id == null ? null : String(id);
}

export function bearerCompanyId(request) {
  const payload = bearerPayload(request);
  return payload?.companyId == null ? null : String(payload.companyId);
}
