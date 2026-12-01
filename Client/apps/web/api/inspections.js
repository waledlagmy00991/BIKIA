import { get, post } from './client';

export function getInspections(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') query.set(key, String(value));
  });
  const suffix = query.toString();
  return get(`/api/inspections${suffix ? `?${suffix}` : ''}`);
}

export function requestInspection(body) {
  return post('/api/inspections', body);
}
