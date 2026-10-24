/*
   Listings data access. The project has no listings backend yet, so there is nothing to read from: this returns an empty
   list rather than inventing fake data. When a real source exists (API route, database), implement the lookup here;
   the Listings page already passes it the search text and category from the URL, and renders whatever comes back.
   Each listing is expected to look like: { id, title, category, location, quantity, priceLabel, href }.
*/
export const CATEGORIES = ['metals', 'plastics', 'paper', 'glass', 'electronics', 'textiles'];

/** Cleans the raw ?q= and ?category= values from the URL. */
export function parseFilters({ q, category } = {}) {
  const text = (Array.isArray(q) ? q[0] : q) ?? '';
  const cat = (Array.isArray(category) ? category[0] : category) ?? '';
  return {
    q: String(text).trim().slice(0, 80),
    category: CATEGORIES.includes(cat) ? cat : '',
  };
}

/** @returns {Promise<Array>} the listings matching the filters (none until a data source is connected) */
// eslint-disable-next-line no-unused-vars
export async function searchListings({ q = '', category = '' } = {}) {
  return [];
}
