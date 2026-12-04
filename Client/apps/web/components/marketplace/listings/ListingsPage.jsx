import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { getLang, getT } from '@/lib/i18n/server';
import CreateListingButton from './CreateListingButton';
import { DEFAULT_SORT, PRICE_MIN, PRICE_MAX, isFiltered, parseFilters } from '@bikia/catalog/listings';
import { getFilterOptions, searchListings } from '@/lib/listings/backend';
import FilterPanel from './filter-search/FilterPanel';
import FilterToggle from './filter-search/FilterToggle';
import ActiveFilters from './filter-search/ActiveFilters';
import SearchForm from './filter-search/SearchForm';
import ListingsResults from './ListingsResults';
import ListingSkeletons from './ListingSkeletons';
import filterStyles from './filter-search/filter.module.css';
import styles from './listings.module.css';

const toHref = (f, ceiling = PRICE_MAX) => {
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
  const qs = p.toString();
  return qs ? `/listings?${qs}` : '/listings';
};

async function getViewerIds() {
  try {
    const store = await cookies();
    const token = store.get('bikia_access_token')?.value;
    const part = token?.split('.')[1];
    if (!part) return { userId: null, companyId: null };
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return {
      userId: payload?.userId != null ? String(payload.userId) : payload?.sub != null ? String(payload.sub) : null,
      companyId: payload?.companyId != null ? String(payload.companyId) : null,
    };
  } catch {
    return { userId: null, companyId: null };
  }
}

export default async function ListingsPage({ params }) {
  const t = await getT();
  const lang = await getLang();
  const options = await getFilterOptions();
  const viewer = await getViewerIds();
  const rawMaxParam = params?.maxPrice != null && String(params.maxPrice).trim() !== '';
  const rawMinParam = params?.minPrice != null && String(params.minPrice).trim() !== '';
  const searchBound = Number.MAX_SAFE_INTEGER;
  const queryFilters = parseFilters(params, searchBound);
  const allResults = await searchListings({
    ...queryFilters,
    maxPrice: rawMaxParam ? queryFilters.maxPrice : null,
    ceiling: searchBound,
  });
  const results = allResults.filter((item) => {
    if (viewer.companyId && item.companyId && String(item.companyId) === viewer.companyId) return false;
    if (viewer.userId && item.createdById && String(item.createdById) === viewer.userId) return false;
    return true;
  });
  const displayedMax = results.reduce((max, item) => {
    const val = Number(item.priceValue ?? String(item.price ?? '0').replace(/,/g, ''));
    return Number.isFinite(val) && val > max ? Math.ceil(val) : max;
  }, 0);
  const ceiling = !rawMaxParam && !rawMinParam
    ? (displayedMax || options.priceMax || 0)
    : Math.max(options.priceMax || 0, displayedMax);
  const f = parseFilters(params, ceiling);
  const maxActive = ceiling > 0 && f.maxPrice < ceiling;
  const filtered = isFiltered(f, ceiling);
  const num = (n) => Number(n).toLocaleString(lang);
  const resultsPromise = Promise.resolve(results);

  const activeFilters = [];
  if (f.q) {
    activeFilters.push({ label: `${t('listings.search')}: ${f.q}`, href: toHref({ ...f, q: '' }, ceiling) });
  }
  if (f.category) {
    const name = options.categories.find((c) => c.id === f.category)?.name;
    activeFilters.push({ label: name ?? t('listings.category'), href: toHref({ ...f, category: '' }, ceiling) });
  }
  if (f.type) {
    activeFilters.push({ label: t(`listings.type.${f.type}`), href: toHref({ ...f, type: '' }, ceiling) });
  }
  if (f.minPrice > PRICE_MIN) {
    activeFilters.push({
      label: `${t('listings.filter.minPrice')}: ${num(f.minPrice)}`,
      href: toHref({ ...f, minPrice: PRICE_MIN }, ceiling),
    });
  }
  if (maxActive) {
    activeFilters.push({
      label: `${t('listings.filter.maxPrice')}: ${num(f.maxPrice)}`,
      href: toHref({ ...f, maxPrice: ceiling }, ceiling),
    });
  }
  if (f.country) {
    activeFilters.push({
      label: `${t('listings.filter.country')}: ${f.country}`,
      href: toHref({ ...f, country: '' }, ceiling),
    });
  }
  if (f.city) {
    activeFilters.push({ label: `${t('listings.filter.city')}: ${f.city}`, href: toHref({ ...f, city: '' }, ceiling) });
  }
  if (f.condition) {
    activeFilters.push({ label: f.condition, href: toHref({ ...f, condition: '' }, ceiling) });
  }
  if (f.sort !== DEFAULT_SORT) {
    activeFilters.push({ label: t(`listings.sort.${f.sort}`), href: toHref({ ...f, sort: DEFAULT_SORT }, ceiling) });
  }

  return (
    <main className={`${styles.page} ${styles.pageFlush}`}>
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
            <SearchForm t={t} f={f} ceiling={ceiling} />
            <CreateListingButton className={filterStyles.createBtn} />
            <input type="checkbox" id="filters-toggle" className={filterStyles.toggleInput} defaultChecked />
            <FilterToggle label={t('listings.filters')} />
          </div>
        </header>

        <FilterPanel t={t} f={f} options={options} ceiling={ceiling} />

        <div className={styles.results}>
          {activeFilters.length > 0 && <ActiveFilters activeFilters={activeFilters} label={t('listings.filter.active')} />}

          <Suspense fallback={<ListingSkeletons count={6} />}>
            <ListingsResults resultsPromise={resultsPromise} t={t} filtered={filtered} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
