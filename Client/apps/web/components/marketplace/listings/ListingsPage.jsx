import { cookies } from 'next/headers';
import { getLang, getT } from '@/lib/i18n/server';
import { parseFilters } from '@bikia/catalog/listings';
import { getFilterOptions, searchListings } from '@/lib/listings/backend';
import ListingsExplorer from './ListingsExplorer';
import styles from './listings.module.css';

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
        </header>

        <ListingsExplorer
          initialResults={results}
          initialFilters={f}
          ceiling={ceiling}
          options={options}
          viewer={viewer}
          locale={lang}
        />
      </div>
    </main>
  );
}
