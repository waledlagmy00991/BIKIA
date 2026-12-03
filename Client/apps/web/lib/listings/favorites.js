'use client';

export const FAVORITES_KEY = 'bikia:favorites';
export const FAVORITES_EVENT = 'bikia:favorites-updated';

function currentUserId() {
  if (typeof window === 'undefined') return '';
  try {
    const token = window.localStorage.getItem('bikia_access_token');
    if (!token) return '';
    const part = token.split('.')[1];
    if (!part) return '';
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)));
    return String(payload?.userId ?? payload?.sub ?? '').trim();
  } catch {
    return '';
  }
}

function storageKey() {
  const userId = currentUserId();
  return userId ? `${FAVORITES_KEY}:${userId}` : '';
}

export function readFavorites() {
  try {
    const key = storageKey();
    if (!key) return [];
    const value = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function writeFavorites(favorites) {
  const key = storageKey();
  if (!key) return;
  window.localStorage.setItem(key, JSON.stringify(favorites));
  window.dispatchEvent(new Event(FAVORITES_EVENT));
}
