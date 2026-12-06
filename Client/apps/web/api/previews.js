import { get, post } from './client';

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
