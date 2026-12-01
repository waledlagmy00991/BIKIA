import { del, get, patch, post } from './client';

export function getCategories() {
  return get('/admin/categories');
}

export function createListing(formData) {
  return post('/listings/', formData);
}

export function updateListing(listingId, data) {
  return patch(`/listings/${encodeURIComponent(listingId)}`, data);
}

export function deleteListing(listingId) {
  return del(`/listings/${encodeURIComponent(listingId)}`);
}
