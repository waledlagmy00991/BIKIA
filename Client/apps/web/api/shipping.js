import { get } from './client';

export function trackShipment(token) {
  return get(`/shipping/track/${encodeURIComponent(token)}`);
}
