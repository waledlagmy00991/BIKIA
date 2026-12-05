import { get, patch, post } from './client';

export function listOrders(query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const search = params.toString();
  return get(`/orders${search ? `?${search}` : ''}`);
}

export function confirmOrderDelivery(orderId) {
  return patch(`/orders/${encodeURIComponent(orderId)}/delivery/confirm`, {});
}

export function reportOrderNotReceived(orderId, reason) {
  return post(`/orders/${encodeURIComponent(orderId)}/not-received`, { reason });
}
