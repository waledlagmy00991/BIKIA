import { del, get, patch, post } from './client';

export function getCategories() {
  return get('/listings/categories', { auth: false });
}

export function getMyListing(listingId) {
  return get(`/listings/mine/${encodeURIComponent(listingId)}`);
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

export function createDraftListing(formData) {
  return post('/listings/draft', formData);
}

export function saveDraftListing(listingId, data = {}) {
  return patch(`/listings/${encodeURIComponent(listingId)}/draft`, data);
}

export function unarchiveListing(listingId) {
  return post(`/listings/${encodeURIComponent(listingId)}/unarchive`);
}

export function getArchivedListings() {
  return get('/listings/archived');
}

const BACKEND_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');

export function uploadSearchImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  return post('/listings/search-image', formData, { auth: false });
}

export function searchImageUrl(id) {
  return `${BACKEND_URL}/listings/search-image/${encodeURIComponent(id)}`;
}

export function createDemandAlert(payload) {
  return post('/demands', payload);
}

export function parseDemandQuery(query) {
  return get(`/demands/parse?q=${encodeURIComponent(query)}`, { auth: false });
}
