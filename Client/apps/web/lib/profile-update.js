'use client';

export const PROFILE_KEY = 'bikia:profile-update';
export const PROFILE_EVENT = 'bikia:profile-updated';

let cache = null;
let cacheKey = '';

function decodeCurrentUserId() {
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

function storageKey(explicitUserId) {
  const userId = String(explicitUserId ?? decodeCurrentUserId()).trim();
  return userId ? `${PROFILE_KEY}:${userId}` : '';
}

export function readProfileUpdate(explicitUserId) {
  if (typeof window === 'undefined') return {};
  const key = storageKey(explicitUserId);
  if (!key) {
    cache = {};
    cacheKey = '';
    return {};
  }
  if (cache && cacheKey === key) return cache;
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    cache = value && typeof value === 'object' ? value : {};
    cacheKey = key;
  } catch {
    cache = {};
    cacheKey = key;
  }
  return cache;
}

export function reloadProfileUpdate(explicitUserId) {
  cache = null;
  cacheKey = '';
  return readProfileUpdate(explicitUserId);
}

export function writeProfileUpdate(update, explicitUserId) {
  if (typeof window === 'undefined') return {};
  const key = storageKey(explicitUserId);
  if (!key) return {};
  const next = { ...readProfileUpdate(explicitUserId), ...update };
  cache = next;
  cacheKey = key;
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    cache = next;
  }
  window.dispatchEvent(new CustomEvent(PROFILE_EVENT, { detail: next }));
  return next;
}

export function fileToAvatarDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const source = String(reader.result ?? '');
      const image = new Image();
      image.onload = () => {
        try {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext('2d');
          if (!context) {
            resolve(source);
            return;
          }
          const ratio = Math.min(size / (image.width || 1), size / (image.height || 1));
          const width = image.width * ratio;
          const height = image.height * ratio;
          context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch {
          resolve(source);
        }
      };
      image.onerror = () => resolve(source);
      image.src = source;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}
