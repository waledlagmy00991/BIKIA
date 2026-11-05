import Link from 'next/link';
import { getLang, getT } from '@/lib/i18n/server';
import {
  CATEGORIES,
  CONDITIONS,
  LISTING_TYPES,
  SORTS,
  DEFAULT_SORT,
  PRICE_MIN,
  PRICE_MAX,
  PRICE_STEP,
  isFiltered,
  parseFilters,
  searchListings,
} from '@/lib/listings/listings';
import PriceRange from './PriceRange';
import NavForm from './NavForm';
import FlairButton from '@/components/ui/FlairButton';
import styles from './Marketplace.module.css';

/** Every filter lives in the URL, so each combination is shareable and the page
 *  keeps working without client JavaScript. */
const href = (f, patch = {}) => {
  const v = { ...f, ...patch };
  const p = new URLSearchParams();
  if (v.q) p.set('q', v.q);
  if (v.category) p.set('category', v.category);
  if (v.type) p.set('type', v.type);
  if (v.minPrice > PRICE_MIN) p.set('minPrice', String(v.minPrice));
  if (v.maxPrice < PRICE_MAX) p.set('maxPrice', String(v.maxPrice));
  if (v.country) p.set('country', v.country);
  if (v.city) p.set('city', v.city);
  if (v.condition) p.set('condition', v.condition);
  if (v.sort && v.sort !== DEFAULT_SORT) p.set('sort', v.sort);
  const qs = p.toString();
  return qs ? `/listings?${qs}` : '/listings';
};

const CLEAR = {
  q: '',
  category: '',
  type: '',
  minPrice: PRICE_MIN,
  maxPrice: PRICE_MAX,
  country: '',
  city: '',
  condition: '',
  sort: DEFAULT_SORT,
};

/** Non-default filters as [name, value] pairs, so a search keeps the filters
 *  and a filter change keeps the search. */
const pairs = (f) =>
  [
    f.q && ['q', f.q],
    f.category && ['category', f.category],
    f.type && ['type', f.type],
    f.minPrice > PRICE_MIN && ['minPrice', String(f.minPrice)],
    f.maxPrice < PRICE_MAX && ['maxPrice', String(f.maxPrice)],
    f.country && ['country', f.country],
    f.city && ['city', f.city],
    f.condition && ['condition', f.condition],
    f.sort !== DEFAULT_SORT && ['sort', f.sort],
  ].filter(Boolean);

/** Listings page: search and filters live here (not in the navbar); a plain GET form plus links,
 *  so it works without client JavaScript and every search has a shareable URL.
 *  Layout: the filter sidebar is flush against the left edge, header + results beside it. */
export default async function ListingsPage({ params }) {
  const t = await getT();
  const lang = await getLang();
  const f = parseFilters(params);
  const results = await searchListings(f);
  const filtered = isFiltered(f);
  const num = (n) => Number(n).toLocaleString(lang);

  const chips = [
    f.q && { key: 'q', label: `${t('listings.search')}: ${f.q}`, clear: { q: '' } },
    f.category && {
      key: 'category',
      label: t(`listings.cat.${f.category}`),
      clear: { category: '' },
    },
    f.type && {
      key: 'type',
      label: t(`listings.type.${f.type}`),
      clear: { type: '' },
    },
    f.minPrice > PRICE_MIN && {
      key: 'minPrice',
      label: `${t('listings.filter.minPrice')}: ${num(f.minPrice)}`,
      clear: { minPrice: PRICE_MIN },
    },
    f.maxPrice < PRICE_MAX && {
      key: 'maxPrice',
      label: `${t('listings.filter.maxPrice')}: ${num(f.maxPrice)}`,
      clear: { maxPrice: PRICE_MAX },
    },
    f.country && {
      key: 'country',
      label: `${t('listings.filter.country')}: ${f.country}`,
      clear: { country: '' },
    },
    f.city && {
      key: 'city',
      label: `${t('listings.filter.city')}: ${f.city}`,
      clear: { city: '' },
    },
    f.condition && {
      key: 'condition',
      label: t(`listings.cond.${f.condition}`),
      clear: { condition: '' },
    },
    f.sort !== DEFAULT_SORT && {
      key: 'sort',
      label: t(`listings.sort.${f.sort}`),
      clear: { sort: DEFAULT_SORT },
    },
  ].filter(Boolean);

  return (
    <main className={`${styles.page} ${styles.pageFlush}`}>
      <div className={styles.layout}>
        <header className={styles.head}>
          <h1 className={styles.title}>{t('listings.title')}</h1>
          <p className={styles.sub}>{t('listings.sub')}</p>

          <NavForm className={styles.search} action="/listings" role="search" aria-label={t('listings.searchLabel')} key={f.q}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
            <input type="search" name="q" defaultValue={f.q} maxLength={80} placeholder={t('listings.placeholder')} aria-label={t('listings.searchLabel')} />
            {pairs(f)
              .filter(([k]) => k !== 'q')
              .map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
            <FlairButton type="submit" className={styles.searchBtn}>{t('listings.search')}</FlairButton>
          </NavForm>
        </header>

        <aside className={styles.sidebar} aria-label={t('listings.filters')}>
          <input type="checkbox" id="filters-toggle" className={styles.toggleInput} />
          <label htmlFor="filters-toggle" className={styles.toggleBtn}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 5h18l-7 8v5l-4 2v-7z" /></svg>
            {t('listings.filters')}
          </label>

          <div className={styles.sidePanel}>
            <NavForm className={styles.filters} action="/listings" key={JSON.stringify(f)}>
              <h2 className={styles.filtersTitle}>{t('listings.filters')}</h2>
              {f.q && <input type="hidden" name="q" value={f.q} />}

              <div className={styles.fGroup}>
                <label className={styles.fLabel} htmlFor="f-category">{t('listings.category')}</label>
                <div className={styles.selectWrap}>
                  <select id="f-category" name="category" className={styles.field} defaultValue={f.category}>
                    <option value="">{t('listings.cat.all')}</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{t(`listings.cat.${c}`)}</option>
                    ))}
                  </select>
                  <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>

              <fieldset className={styles.fGroup}>
                <legend className={styles.fLabel}>{t('listings.filter.type')}</legend>
                <div className={`${styles.radioRow} ${styles.radioRowInline}`}>
                  <label>
                    <input type="radio" name="type" value="" defaultChecked={f.type === ''} />
                    {t('listings.filter.any')}
                  </label>
                  {LISTING_TYPES.map((type) => (
                    <label key={type}>
                      <input type="radio" name="type" value={type} defaultChecked={f.type === type} />
                      {t(`listings.type.${type}`)}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className={styles.fGroup}>
                <legend className={styles.fLabel}>{t('listings.filter.price')}</legend>
                <PriceRange
                  key={`${f.minPrice}-${f.maxPrice}`}
                  min={f.minPrice}
                  max={f.maxPrice}
                  ceiling={PRICE_MAX}
                  step={PRICE_STEP}
                  minLabel={t('listings.filter.minPrice')}
                  maxLabel={t('listings.filter.maxPrice')}
                />
              </fieldset>

              <fieldset className={styles.fGroup}>
                <legend className={styles.fLabel}>{t('listings.filter.location')}</legend>
                <input className={styles.field} type="text" name="country" defaultValue={f.country} maxLength={60} placeholder={t('listings.filter.countryPh')} aria-label={t('listings.filter.country')} />
                <input className={styles.field} type="text" name="city" defaultValue={f.city} maxLength={60} placeholder={t('listings.filter.cityPh')} aria-label={t('listings.filter.city')} />
              </fieldset>

              <fieldset className={styles.fGroup}>
                <legend className={styles.fLabel}>{t('listings.filter.condition')}</legend>
                <div className={styles.radioRow}>
                  <label>
                    <input type="radio" name="condition" value="" defaultChecked={f.condition === ''} />
                    {t('listings.filter.any')}
                  </label>
                  {CONDITIONS.map((c) => (
                    <label key={c}>
                      <input type="radio" name="condition" value={c} defaultChecked={f.condition === c} />
                      {t(`listings.cond.${c}`)}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className={styles.fGroup}>
                <label className={styles.fLabel} htmlFor="f-sort">{t('listings.filter.sort')}</label>
                <div className={styles.selectWrap}>
                  <select id="f-sort" name="sort" className={styles.field} defaultValue={f.sort}>
                    {SORTS.map((s) => (
                      <option key={s} value={s}>{t(`listings.sort.${s}`)}</option>
                    ))}
                  </select>
                  <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>

              <div className={styles.fActions}>
                <button type="submit" className={styles.apply}>{t('listings.filter.apply')}</button>
                <Link href={href(f, CLEAR)} className={styles.reset}>{t('listings.filter.clear')}</Link>
              </div>
            </NavForm>
          </div>
        </aside>

        <div className={styles.results}>
          {chips.length > 0 && (
            <ul className={styles.activeRow} aria-label={t('listings.filter.active')}>
              {chips.map((c) => (
                <li key={c.key}>
                  <Link href={href(f, c.clear)} className={styles.activeChip}>
                    {c.label}
                    <span aria-hidden="true">×</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {results.length > 0 ? (
            <ul className={styles.grid}>
              {results.map((l) => (
                <li key={l.id} className={styles.card}>
                  <Link href={l.href}>
                    <h2>{l.title}</h2>
                    <p>{[l.category && t(`listings.cat.${l.category}`), l.location, l.quantity].filter(Boolean).join(' · ')}</p>
                    {l.priceLabel && <b>{l.priceLabel}</b>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty} role="status">
              <h2>{filtered ? t('listings.emptyMatch') : t('listings.emptyNone')}</h2>
              <p>{filtered ? t('listings.emptyMatchText') : t('listings.emptyNoneText')}</p>
              {filtered && <Link href="/listings" className={styles.clear}>{t('listings.clear')}</Link>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
