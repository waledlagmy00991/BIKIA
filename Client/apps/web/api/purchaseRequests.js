import { get, post } from './client';

export function getPurchasePayQuote(id, addressId) {
  const query = addressId ? `?addressId=${encodeURIComponent(addressId)}` : '';
  return get(`/api/purchase-requests/${encodeURIComponent(id)}/pay-quote${query}`);
}

export function listPurchaseRequests(view) {
  return get(`/api/purchase-requests${view === 'seller' ? '?view=seller' : ''}`);
}

export function getPurchaseRequest(id) {
  return get(`/api/purchase-requests/${encodeURIComponent(id)}`);
}

export function purchaseRequestAction(body) {
  return post('/api/purchase-requests', body);
}

export function createPurchaseRequest({ listingId, quantity, noteToSeller }) {
  return purchaseRequestAction({ action: 'create', listingId, quantity, noteToSeller });
}
