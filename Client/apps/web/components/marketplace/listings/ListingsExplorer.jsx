'use client';

import { useState } from 'react';
import {
  DEFAULT_SORT,
  PRICE_MIN,
  isFiltered,
  normalizeListing,
  parseFilters,
} from '@bikia/catalog/listings';
import { backendBase } from '@/lib/backend/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { logAction } from '@/lib/log';
import CreateListingButton from './CreateListingButton';
import FilterPanel from './filter-search/FilterPanel';
import FilterToggle from './filter-search/FilterToggle';
import SearchForm from './filter-search/SearchForm';
import ActiveFilters from './filter-search/ActiveFilters';
import ListingsResults from './ListingsResults';
import filterStyles from './filter-search/filter.module.css';
import styles from './listings.module.css';

const toHistoryParams = (f, ceiling) => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.image) p.set('image', f.image);
  if (f.category) p.set('category', f.category);
  if (f.type) p.set('type', f.type);
  if (f.minPrice > PRICE_MIN) p.set('minPrice', f.minPrice);
  if (f.maxPrice < ceiling) p.set('maxPrice', f.maxPrice);
  if (f.country) p.set('country', f.country);
  if (f.city) p.set('city', f.city);
  if (f.condition) p.set('condition', f.condition);
  if (f.sort !== DEFAULT_SORT) p.set('sort', f.sort);
  return p;
};

const toApiParams = (f, ceiling) => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.image) p.set('image', f.image);
  if (f.category) p.set('categoryId', f.category);
  if (f.type) p.set('type', f.type);
  if (f.minPrice > PRICE_MIN) p.set('minPrice', String(f.minPrice));
  if (f.maxPrice < ceiling) p.set('maxPrice', String(f.maxPrice));
  if (f.country) p.set('governorate', f.country);
  if (f.city) p.set('city', f.city);
  if (f.condition) p.set('condition', f.condition);
  if (f.sort) p.set('sort', f.sort);
  return p;
};

const formToFilters = (formData, ceiling) => {
  const num = (key) => {
    const raw = String(formData.get(key) ?? '').trim();
    if (raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  const bound = ceiling > 0 ? ceiling : Number.MAX_SAFE_INTEGER;
  const minPrice = Math.min(Math.max(num('minPrice') ?? PRICE_MIN, PRICE_MIN), bound);
  const maxRaw = num('maxPrice');
  const maxPrice = Math.min(Math.max(maxRaw ?? bound, PRICE_MIN), bound);
  return parseFilters({
    q: formData.get('q') ?? '',
    image: formData.get('image') ?? '',
    category: formData.get('category') ?? '',
    type: formData.get('type') ?? '',
    minPrice,
    maxPrice,
    country: formData.get('country') ?? '',
    city: formData.get('city') ?? '',
    condition: formData.get('condition') ?? '',
    sort: formData.get('sort') ?? '',
  }, ceiling);
};

export default function ListingsExplorer({
  initialResults,
  initialFilters,
  ceiling,
  options,
  viewer,
  locale,
}) {
  const { t } = usePreferences();
  const [f, setF] = useState(initialFilters);
  const [results, setResults] = useState(initialResults);
  const [loading, setLoading] = useState(false);

  const companyId = viewer?.companyId ?? null;
  const userId = viewer?.userId ?? null;
  const visibleToViewer = (item) =>
    !(companyId && item.companyId && String(item.companyId) === companyId) &&
    !(userId && item.createdById && String(item.createdById) === userId);

  const applyFilters = async (next, logName) => {
    const bound = ceiling > 0 ? ceiling : Number.MAX_SAFE_INTEGER;
    const safe = parseFilters(next, bound);
    setF(safe);
    setLoading(true);

    const history = toHistoryParams(safe, ceiling);
    const qs = history.toString();
    window.history.replaceState(null, '', qs ? `/listings?${qs}` : '/listings');

    try {
      const base = backendBase();
      const api = toApiParams(safe, ceiling);
      const response = base ? await fetch(`${base}/listings?${api}`, { cache: 'no-store' }) : null;
      const body = response?.ok ? await response.json().catch(() => ({})) : {};
      const items = (Array.isArray(body?.data) ? body.data : [])
        .map(normalizeListing)
        .filter(visibleToViewer);
      setResults(items);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
    if (logName) logAction(logName, { params: Object.fromEntries(history) });
  };

  const onFormSubmit = (logName) => (event) => {
    event.preventDefault();
    applyFilters(formToFilters(new FormData(event.currentTarget), ceiling), logName);
  };

  const filtered = isFiltered(f, ceiling);
  const num = (n) => Number(n).toLocaleString(locale);
  const maxActive = ceiling > 0 && f.maxPrice < ceiling;

  const clearPatch = (patch) => () => applyFilters({ ...f, ...patch });
  const activeFilters = [];
  if (f.q) activeFilters.push({ label: `${t('listings.search')}: ${f.q}`, onClear: clearPatch({ q: '' }) });
  if (f.category) {
    const name = options.categories.find((c) => c.id === f.category)?.name;
    activeFilters.push({ label: name ?? t('listings.category'), onClear: clearPatch({ category: '' }) });
  }
  if (f.type) activeFilters.push({ label: t(`listings.type.${f.type}`), onClear: clearPatch({ type: '' }) });
  if (f.minPrice > PRICE_MIN) {
    activeFilters.push({ label: `${t('listings.filter.minPrice')}: ${num(f.minPrice)}`, onClear: clearPatch({ minPrice: PRICE_MIN }) });
  }
  if (maxActive) {
    activeFilters.push({ label: `${t('listings.filter.maxPrice')}: ${num(f.maxPrice)}`, onClear: clearPatch({ maxPrice: ceiling }) });
  }
  if (f.country) activeFilters.push({ label: `${t('listings.filter.country')}: ${f.country}`, onClear: clearPatch({ country: '' }) });
  if (f.city) activeFilters.push({ label: `${t('listings.filter.city')}: ${f.city}`, onClear: clearPatch({ city: '' }) });
  if (f.condition) activeFilters.push({ label: f.condition, onClear: clearPatch({ condition: '' }) });
  if (f.sort !== DEFAULT_SORT) {
    activeFilters.push({ label: t(`listings.sort.${f.sort}`), onClear: clearPatch({ sort: DEFAULT_SORT }) });
  }

  return (
    <>
      <div className={filterStyles.searchRow}>
        <SearchForm key={f.q} f={f} ceiling={ceiling} onSubmit={onFormSubmit('listings.search')} />
        <CreateListingButton className={filterStyles.createBtn} />
        <input type="checkbox" id="filters-toggle" className={filterStyles.toggleInput} defaultChecked={filtered} />
        <FilterToggle label={t('listings.filters')} />
      </div>

      <FilterPanel key={JSON.stringify(f)} f={f} options={options} ceiling={ceiling} onApply={onFormSubmit('listings.filters')} onReset={() => applyFilters(parseFilters({}, ceiling))} />

      <div className={styles.results} aria-busy={loading}>
        <div style={loading ? { opacity: 0.55, pointerEvents: 'none', transition: 'opacity .15s ease' } : undefined}>
          {activeFilters.length > 0 && <ActiveFilters items={activeFilters} label={t('listings.filter.active')} />}
          <ListingsResults results={results} filtered={filtered} />
        </div>
      </div>
    </>
  );
}
