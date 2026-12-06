import { get, post } from './client';

export function previewRequestToInspection(request) {
  if (!request || typeof request !== 'object') return null;
  const delivered = Boolean(request.previewDeliveredAt) || String(request.status ?? '').toUpperCase() === 'COMPLETED';
  return {
    id: request.id,
    ...(request.listingId ? { listingId: request.listingId } : {}),
    ...(request.auctionId ? { auctionId: request.auctionId } : {}),
    fee: request.serviceFee,
    status: delivered ? 'completed' : 'in-progress',
    requestedAt: request.createdAt,
    paidAt: request.paidAt,
    completedAt: request.previewDeliveredAt ?? request.completedAt ?? null,
  };
}

export function requestPreview(body) {
  return post('/previews/requests', body);
}

export function getMyPreviews() {
  return get('/previews/mine');
}

export function getPreviewRequests() {
  return get('/previews/admin/requests');
}

export function getPreviewListing(listingId) {
  return get(`/previews/admin/listings/${listingId}`);
}

export function uploadPreviewVideo(listingId, file) {
  const form = new FormData();
  form.append('video', file);
  return post(`/previews/admin/listings/${listingId}/video`, form);
}

export function uploadPreviewRequest(requestId, file) {
  const form = new FormData();
  form.append('video', file);
  return post(`/previews/admin/requests/${requestId}/video`, form);
}
