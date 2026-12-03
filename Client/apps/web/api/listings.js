import { del, get, patch, post } from './client';

export function getCategories() {
  return get('/listings/categories', { auth: false });
}

export function getMyListing(listingId) {
  return get(`/listings/mine/${encodeURIComponent(listingId)}`);
}

export function createListing(formData) {
  return post('/api/listings', formData);
}

export function updateListing(listingId, data) {
  return patch(`/listings/${encodeURIComponent(listingId)}`, data);
}

export function deleteListing(listingId) {
  return del(`/listings/${encodeURIComponent(listingId)}`);
}
