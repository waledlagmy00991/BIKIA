const TTL_MS = 30 * 60 * 1000;
const MAX_IMAGES = 10;
const MAX_VIDEOS = 2;

const store = new Map();

function prune() {
  const now = Date.now();
  for (const [sid, entry] of store.entries()) {
    if (now - entry.updatedAt > TTL_MS) store.delete(sid);
  }
}

export function addSessionMedia(sessionId, { images = [], videos = [] }) {
  prune();
  const entry = store.get(sessionId) || { images: [], videos: [], updatedAt: Date.now() };
  for (const img of images) {
    if (entry.images.length < MAX_IMAGES) entry.images.push(img);
  }
  for (const vid of videos) {
    if (entry.videos.length < MAX_VIDEOS) entry.videos.push(vid);
  }
  entry.updatedAt = Date.now();
  store.set(sessionId, entry);
  return { imagesCount: entry.images.length, videosCount: entry.videos.length };
}

export function getSessionMedia(sessionId) {
  prune();
  const entry = store.get(sessionId);
  if (!entry) return { images: [], videos: [] };
  return { images: entry.images, videos: entry.videos };
}

export function clearSessionMedia(sessionId) {
  store.delete(sessionId);
}
