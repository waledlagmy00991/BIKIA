import {
  CATEGORIES,
  CONDITIONS,
  getFilterOptions as getRemoteFilterOptions,
  getListingById as getRemoteListingById,
  searchListings as searchRemoteListings,
} from '@bikia/catalog/listings';
import { listingCategoryName } from './categories';

function baseCategories() {
  return CATEGORIES.map((id) => ({ id, name: listingCategoryName(id) }));
}

export async function getFilterOptions() {
  const remote = await getRemoteFilterOptions();
  const categories = [...(remote.categories ?? [])];
  const conditions = [...(remote.conditions ?? [])];

  for (const base of baseCategories()) {
    if (!categories.some((category) => category.id === base.id)) categories.push(base);
  }

  for (const condition of CONDITIONS) {
    if (!conditions.includes(condition)) conditions.push(condition);
  }

  return { ...remote, categories, conditions };
}

export async function searchListings(filters = {}) {
  return searchRemoteListings(filters);
}

export async function getListingById(id) {
  return getRemoteListingById(id);
}
