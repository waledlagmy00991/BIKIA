export const CATEGORIES = ['metals', 'plastics', 'paper', 'glass', 'leather', 'wood','others'];
export const CONDITIONS = ['new', 'used', 'scrap'];
export const LISTING_TYPES = ['fixed', 'dynamic'];
export const SORTS = ['newest', 'price-asc', 'price-desc'];
export const DEFAULT_SORT = 'newest';
export const PRICE_MIN = 0;
export const PRICE_MAX = 500000;
export const PRICE_STEP = 100;

const text = (value, max) => {
  if (Array.isArray(value)) value = value[0];
  return String(value ?? '').trim().slice(0, max);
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
export function parseFilters(params = {}) {
  const { q, category, type, minPrice, maxPrice, country, city, condition, sort } = params;
  const lo = Math.min(Math.max(amount(minPrice) ?? PRICE_MIN, PRICE_MIN), PRICE_MAX);
  const hi = Math.min(Math.max(amount(maxPrice) ?? PRICE_MAX, PRICE_MIN), PRICE_MAX);

  return {
    q: text(q, 80),
    category: oneOf(category, CATEGORIES),
    type: oneOf(type, LISTING_TYPES),
    minPrice: Math.min(lo, hi),
    maxPrice: Math.max(lo, hi),
    country: text(country, 60).toLowerCase(),
    city: text(city, 60).toLowerCase(),
    condition: oneOf(condition, CONDITIONS),
    sort: oneOf(sort, SORTS) || DEFAULT_SORT,
  };
}

export function isFiltered(f) {
  return Boolean(
    f.q ||
    f.category ||
    f.type ||
    f.minPrice > PRICE_MIN ||
    f.maxPrice < PRICE_MAX ||
    f.country ||
    f.city ||
    f.condition ||
    f.sort !== DEFAULT_SORT
  );
}
export async function searchListings({
  q = '',
  category = '',
  type = '',
  minPrice = PRICE_MIN,
  maxPrice = PRICE_MAX,
  country = '',
  city = '',
  condition = '',
  sort = DEFAULT_SORT,
} = {}) {
  return [];
}
