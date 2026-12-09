'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CATEGORIES,
  CONDITIONS,
  DEFAULT_SORT,
  PRICE_MAX,
  PRICE_MIN,
  isFiltered,
  normalizeListing,
  parseFilters,
} from '@bikia/catalog/listings';
import { backendBase } from '@/lib/backend/client';
import { listingCategoryName } from '@/lib/listings/categories';
import { notifyDataRefreshEnd } from '@/lib/data-refresh';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { logAction } from '@/lib/log';
import CreateListingButton from './CreateListingButton';
import FilterPanel from './filter-search/FilterPanel';
import FilterToggle from './filter-search/FilterToggle';
import SearchForm from './filter-search/SearchForm';
import ActiveFilters from './filter-search/ActiveFilters';
import ListingsResults from './ListingsResults';
import ListingSkeletons from './ListingSkeletons';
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
  initialResults = [],
  initialFilters,
  ceiling = 0,
  options = null,
  viewer,
  locale,
}) {
  const { t } = usePreferences();
  const [f, setF] = useState(initialFilters);
  const [results, setResults] = useState(initialResults);
  const [loading, setLoading] = useState(false);
  const [panelEpoch, setPanelEpoch] = useState(0);
  const [opts, setOpts] = useState(options);
  const [ceilingState, setCeilingState] = useState(ceiling > 0 ? ceiling : 0);
  const requestSeq = useRef(0);
  const mounted = useRef(false);
  const bound = ceilingState > 0 ? ceilingState : Number.MAX_SAFE_INTEGER;

  const companyId = viewer?.companyId ?? null;
  const userId = viewer?.userId ?? null;

  const loadResults = useCallback(async (safe, { silent = false } = {}) => {
    const seq = ++requestSeq.current;
    if (!silent) setLoading(true);
    try {
      const base = backendBase();
      const api = toApiParams(safe, bound);
      const response = base ? await fetch(`${base}/listings?${api}`, { cache: 'no-store' }) : null;
      const body = response?.ok ? await response.json().catch(() => ({})) : {};
      const items = (Array.isArray(body?.data) ? body.data : [])
        .map(normalizeListing)
        .filter((item) =>
          !(companyId && item.companyId && String(item.companyId) === companyId) &&
          !(userId && item.createdById && String(item.createdById) === userId)
        );
      if (seq === requestSeq.current) setResults(items);
      return items;
    } catch {
      if (seq === requestSeq.current) setResults([]);
      return [];
    } finally {
      if (seq === requestSeq.current) {
        if (!silent) setLoading(false);
        notifyDataRefreshEnd();
      }
    }
  }, [bound, companyId, userId]);

  const fetchOptions = useCallback(async () => {
    if (options) return options;
    try {
      const base = backendBase();
      if (!base) return null;
      const response = await fetch(`${base}/listings/filters`, { cache: 'no-store' });
      const remote = response?.ok ? await response.json().catch(() => ({})) : {};
      const data = remote?.data ?? remote ?? {};
      const categories = [...(Array.isArray(data.categories) ? data.categories : [])];
      for (const id of CATEGORIES) {
        if (!categories.some((category) => category.id === id)) {
          categories.push({ id, name: listingCategoryName(id) });
        }
      }
      const conditions = [...(Array.isArray(data.conditions) ? data.conditions : [])];
      for (const condition of CONDITIONS) {
        if (!conditions.includes(condition)) conditions.push(condition);
      }
      const merged = { ...data, categories, conditions };
      setOpts(merged);
      return merged;
    } catch {
      return null;
    }
  }, [options]);

  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    (async () => {
      const [items, optsData] = await Promise.all([loadResults(f), fetchOptions()]);
      if (ceiling > 0) return;
      const displayedMax = (items ?? []).reduce((max, item) => {
        const val = Number(item.priceValue ?? String(item.price ?? '0').replace(/,/g, ''));
        return Number.isFinite(val) && val > max ? Math.ceil(val) : max;
      }, 0);
      const next = Math.max(Number(optsData?.priceMax) || 0, displayedMax);
      setCeilingState(next > 0 ? next : PRICE_MAX);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onRefresh = () => loadResults(f);
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [loadResults, f]);

  const applyFilters = (next, { push = true, remountPanel = false, logName } = {}) => {
    const safe = parseFilters(next, bound);
    setF(safe);
    if (remountPanel) setPanelEpoch((epoch) => epoch + 1);

    const history = toHistoryParams(safe, bound);
    const qs = history.toString();
    const url = qs ? `/listings?${qs}` : '/listings';
    if (push) {
      window.history.pushState(null, '', url);
    } else {
      window.history.replaceState(null, '', url);
    }

    loadResults(safe);
    if (logName) logAction(logName, { params: Object.fromEntries(history) });
  };

  useEffect(() => {
    const onPopState = () => {
      const params = Object.fromEntries(new URLSearchParams(window.location.search));
      const safe = parseFilters(params, bound);
      setF(safe);
      setPanelEpoch((epoch) => epoch + 1);
      loadResults(safe);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadResults, bound]);

  const onFormSubmit = (logName) => (event) => {
    event.preventDefault();
    applyFilters(formToFilters(new FormData(event.currentTarget), bound), { logName });
  };

  const filtered = isFiltered(f, bound);
  const num = (n) => Number(n).toLocaleString(locale);
  const maxActive = ceilingState > 0 && f.maxPrice < ceilingState;

  const clearPatch = (patch) => () => applyFilters({ ...f, ...patch }, { remountPanel: true });
  const activeFilters = [];
  if (f.q) activeFilters.push({ label: `${t('listings.search')}: ${f.q}`, onClear: clearPatch({ q: '' }) });
  if (f.category) {
    const name = (opts?.categories ?? []).find((c) => c.id === f.category)?.name;
    activeFilters.push({ label: name ?? t('listings.category'), onClear: clearPatch({ category: '' }) });
  }
  if (f.type) activeFilters.push({ label: t(`listings.type.${f.type}`), onClear: clearPatch({ type: '' }) });
  if (f.minPrice > PRICE_MIN) {
    activeFilters.push({ label: `${t('listings.filter.minPrice')}: ${num(f.minPrice)}`, onClear: clearPatch({ minPrice: PRICE_MIN }) });
  }
  if (maxActive) {
    activeFilters.push({ label: `${t('listings.filter.maxPrice')}: ${num(f.maxPrice)}`, onClear: clearPatch({ maxPrice: bound }) });
  }
  if (f.country) activeFilters.push({ label: `${t('listings.filter.country')}: ${f.country}`, onClear: clearPatch({ country: '' }) });
  if (f.city) activeFilters.push({ label: `${t('listings.filter.city')}: ${f.city}`, onClear: clearPatch({ city: '' }) });
  if (f.condition) activeFilters.push({ label: f.condition, onClear: clearPatch({ condition: '' }) });
  if (f.sort !== DEFAULT_SORT) {
    activeFilters.push({ label: t(`listings.sort.${f.sort}`), onClear: clearPatch({ sort: DEFAULT_SORT }) });
  }

  return (
    <div className={styles.layout}>
      <header className={styles.head}>
        <h1 className={styles.title}>
          {t('listings.title')
            .split(' ')
            .map((word, index) =>
              index === 0 ? (
                word + ' '
              ) : (
                <span key={index} className={styles.highlight}>
                  {word}
                </span>
              ),
            )}
        </h1>
        <p className={styles.sub}>{t('listings.sub')}</p>

        <div className={filterStyles.searchRow}>
          <SearchForm key={f.q} f={f} ceiling={bound} onSubmit={onFormSubmit('listings.search')} />
          <CreateListingButton className={filterStyles.createBtn} />
          <input type="checkbox" id="filters-toggle" className={filterStyles.toggleInput} />
          <FilterToggle label={t('listings.filters')} />
        </div>
      </header>

      <FilterPanel key={panelEpoch} f={f} options={opts ?? { categories: [], conditions: [], priceMax: 0 }} ceiling={bound} onApply={onFormSubmit('listings.filters')} onReset={() => applyFilters(parseFilters({}, bound), { push: false, remountPanel: true })} />

      <div className={styles.results} aria-busy={loading}>
        {activeFilters.length > 0 && <ActiveFilters items={activeFilters} label={t('listings.filter.active')} />}
        {loading ? <ListingSkeletons count={8} /> : <ListingsResults results={results} filtered={filtered} filters={f} />}
      </div>
    </div>
  );
}
