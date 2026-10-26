export const CATEGORIES = ['metals', 'plastics', 'paper', 'glass', 'electronics', 'textiles'];

export function parseFilters({ q, category } = {}) {
  const text = (Array.isArray(q) ? q[0] : q) ?? '';
  const cat = (Array.isArray(category) ? category[0] : category) ?? '';
  return {
    q: String(text).trim().slice(0, 80),
    category: CATEGORIES.includes(cat) ? cat : '',
  };
}

// eslint-disable-next-line no-unused-vars
export async function searchListings({ q = '', category = '' } = {}) {
  return [];
}
