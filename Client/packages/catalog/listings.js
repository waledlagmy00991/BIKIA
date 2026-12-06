export const CATEGORIES = ['metals', 'plastics', 'paper', 'glass', 'leather', 'wood', 'others'];
export const CONDITIONS = ['new', 'used', 'scrap'];
export const LISTING_TYPES = ['fixed', 'dynamic'];
export const SORTS = ['newest', 'price-asc', 'price-desc'];
export const DEFAULT_SORT = 'newest';
export const PRICE_MIN = 0;
export const PRICE_MAX = 500000;
export const PRICE_STEP = 100;

const BACKEND = (process.env.BACKEND_API_URL || 'http://127.0.0.1:3000/api').replace(/\/+$/, '');
const API = `${BACKEND}/listings`;
const EMPTY_OPTIONS = { categories: [], conditions: [], priceMax: 0 };

const text = (value, max) => {
  if (Array.isArray(value)) value = value[0];
  return String(value ?? '')
    .trim()
    .slice(0, max);
};
const amount = (value) => {
  const raw = text(value, 12).replace(/\D/g, '');
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};
const oneOf = (value, list) => {
  const v = text(value, 40);
  return list.includes(v) ? v : '';
};

const listingImages = (listing) => {
  const source = listing.images ?? listing.photos ?? [];
  const images = (Array.isArray(source) ? source : [source])
    .map((image) => (typeof image === 'string' ? image : (image?.url ?? image?.imageUrl)))
    .filter((image) => typeof image === 'string' && image.length > 0);
  if (images.length) return images;
  const cover = listing.coverImage ?? listing.imageUrl ?? listing.image;
  const coverUrl = typeof cover === 'string' ? cover : (cover?.url ?? cover?.imageUrl);
  return coverUrl ? [coverUrl] : [];
};

export const normalizeListing = (listing) => ({
  ...listing,
  id: listing.id,
  href: `/listings/${listing.id}`,
  title: listing.title ?? '',
  category: listing.category?.name ?? listing.category ?? '',
  type: typeof listing.type === 'string' ? listing.type.trim().toLowerCase() : listing.type,
  location: listing.location ?? [listing.city, listing.governorate ?? listing.country].filter(Boolean).join(', '),
  quantity: listing.quantity ?? '',
  priceValue: Number(listing.price ?? 0),
  price: Number(listing.price ?? 0).toLocaleString('en-US'),
  unit: listing.unit ?? '',
  images: listingImages(listing),
});

export function parseFilters(params = {}, ceiling = PRICE_MAX) {
  const bound = ceiling > 0 ? ceiling : PRICE_MAX;
  const { q, category, type, minPrice, maxPrice, country, city, condition, sort, image } = params;
  const lo = Math.min(Math.max(amount(minPrice) ?? PRICE_MIN, PRICE_MIN), bound);
  const hi = Math.min(Math.max(amount(maxPrice) ?? bound, PRICE_MIN), bound);

  return {
    q: text(q, 80),
    image: text(image, 80),
    category: text(category, 60),
    type: oneOf(type, LISTING_TYPES),
    minPrice: Math.min(lo, hi),
    maxPrice: Math.max(lo, hi),
    country: text(country, 60),
    city: text(city, 60),
    condition: text(condition, 80),
    sort: oneOf(sort, SORTS) || DEFAULT_SORT,
  };
}

export function isFiltered(f, ceiling = PRICE_MAX) {
  return Boolean(
    f.q ||
    f.image ||
    f.category ||
    f.type ||
    f.minPrice > PRICE_MIN ||
    f.maxPrice < ceiling ||
    f.country ||
    f.city ||
    f.condition ||
    f.sort !== DEFAULT_SORT,
  );
}

export async function getFilterOptions() {
  try {
    const r = await fetch(`${API}/filters`, { cache: 'no-store' });
    if (r.ok) {
      const body = await r.json();
      return body.data ?? EMPTY_OPTIONS;
    }
  } catch {}
  try {
    const r = await fetch(`${API}/categories`, { cache: 'no-store' });
    if (!r.ok) return EMPTY_OPTIONS;
    const body = await r.json();
    const categories = Array.isArray(body?.data) ? body.data : [];
    return { ...EMPTY_OPTIONS, categories };
  } catch {
    return EMPTY_OPTIONS;
  }
}

export async function searchListings({
  q = '',
  image = '',
  category = '',
  type = '',
  minPrice = PRICE_MIN,
  maxPrice = null,
  ceiling = PRICE_MAX,
  country = '',
  city = '',
  condition = '',
  sort = DEFAULT_SORT,
} = {}) {
  const p = new URLSearchParams();
  const bound = ceiling > 0 ? ceiling : PRICE_MAX;
  if (q) p.set('q', q);
  if (image) p.set('image', image);
  if (category) p.set('categoryId', category);
  if (type) p.set('type', type);
  if (minPrice > PRICE_MIN) p.set('minPrice', String(minPrice));
  if (maxPrice != null && maxPrice < bound) p.set('maxPrice', String(maxPrice));
  if (country) p.set('governorate', country);
  if (city) p.set('city', city);
  if (condition) p.set('condition', condition);
  if (sort) p.set('sort', sort);

  try {
    const r = await fetch(`${API}?${p}`, { cache: 'no-store' });
    if (!r.ok) return [];
    const body = await r.json();
    return (body.data ?? []).map(normalizeListing);
  } catch {
    return [];
  }
}

export async function getListingById(id) {
  try {
    const response = await fetch(`${API}/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (response.ok) {
      const body = await response.json();
      const listing = body.data ?? body;
      if (listing) return normalizeListing(listing);
    }
  } catch {}

  try {
    const response = await fetch(API, { cache: 'no-store' });
    if (!response.ok) return null;
    const body = await response.json();
    const listing = (body.data ?? []).find((item) => String(item.id) === String(id));
    return listing ? normalizeListing(listing) : null;
  } catch {
    return null;
  }
}
