export function bearerToken(request) {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function bearerSubject(request) {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    const id = payload?.userId ?? payload?.sub;
    return id == null ? null : String(id);
  } catch {
    return null;
  }
}
