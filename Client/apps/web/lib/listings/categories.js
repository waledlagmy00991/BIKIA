const CATEGORY_LABELS = {
  metals: 'Metals',
  plastics: 'Plastic',
  paper: 'Paper & Cardboard',
  glass: 'Glass',
  leather: 'Leather',
  wood: 'Wood',
  others: 'Others',
};

const text = (value) => String(value ?? '').trim();

export function listingCategoryName(categoryId, customCategory = '') {
  if (categoryId === 'others' && customCategory) return text(customCategory);
  return CATEGORY_LABELS[categoryId] ?? text(categoryId);
}
