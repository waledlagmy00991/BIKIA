import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { CATEGORIES, parseFilters, searchListings } from '@/lib/listings/listings';
import styles from './Marketplace.module.css';

const href = (q, category) => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (category) p.set('category', category);
  const qs = p.toString();
  return qs ? `/listings?${qs}` : '/listings';
};

/**
 * Listings page: the search field and category filters live here (not in the navbar). It is a plain GET form plus links,
 * so it works without client JavaScript and every search has a shareable URL. Results come from lib/listings/listings.js.
 */
export default async function ListingsPage({ params }) {
  const t = await getT();
  const { q, category } = parseFilters(params);
  const results = await searchListings({ q, category });
  const filtered = Boolean(q || category);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('listings.title')}</h1>
      <p className={styles.sub}>{t('listings.sub')}</p>

      <form className={styles.search} action="/listings" method="get" role="search" aria-label={t('listings.searchLabel')}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input type="search" name="q" defaultValue={q} maxLength={80} placeholder={t('listings.placeholder')} aria-label={t('listings.searchLabel')} />
        {category && <input type="hidden" name="category" value={category} />}
        <button type="submit">{t('listings.search')}</button>
      </form>

      <nav className={styles.chips} aria-label={t('listings.category')}>
        <Link href={href(q, '')} className={styles.chip} aria-current={category === '' ? 'true' : undefined}>{t('listings.cat.all')}</Link>
        {CATEGORIES.map((c) => (
          <Link key={c} href={href(q, c)} className={styles.chip} aria-current={category === c ? 'true' : undefined}>{t(`listings.cat.${c}`)}</Link>
        ))}
      </nav>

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
    </main>
  );
}
