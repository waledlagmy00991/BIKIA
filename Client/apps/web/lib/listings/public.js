import { normalizeListing } from '@bikia/catalog/listings';
import { backendBase } from '@/lib/backend/client';

export async function getPublicListing(id) {
  const base = backendBase();
  if (!base || !id) return null;
  try {
    const response = await fetch(`${base}/listings/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (response.ok) {
      const body = await response.json().catch(() => ({}));
      const listing = body?.data ?? body;
      if (listing) return normalizeListing(listing);
    }
  } catch {}

  try {
    const response = await fetch(`${base}/listings`, { cache: 'no-store' });
    if (!response.ok) return null;
    const body = await response.json().catch(() => ({}));
    const listing = (body?.data ?? []).find((item) => String(item.id) === String(id));
    return listing ? normalizeListing(listing) : null;
  } catch {
    return null;
  }
}
