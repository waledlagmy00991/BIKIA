'use client';

export const PROFILE_KEY = 'bikia:profile-update';
export const PROFILE_EVENT = 'bikia:profile-updated';

let cache = null;

export function readProfileUpdate() {
  if (cache) return cache;
  if (typeof window === 'undefined') return {};
  try {
    const value = JSON.parse(window.localStorage.getItem(PROFILE_KEY) ?? '{}');
    cache = value && typeof value === 'object' ? value : {};
  } catch {
    cache = {};
  }
  return cache;
}

export function reloadProfileUpdate() {
  cache = null;
  return readProfileUpdate();
}

export function writeProfileUpdate(update) {
  const next = { ...readProfileUpdate(), ...update };
  cache = next;
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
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
