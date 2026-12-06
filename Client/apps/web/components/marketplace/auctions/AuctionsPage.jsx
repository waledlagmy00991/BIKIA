import Link from 'next/link';
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { getLang, getT } from '@/lib/i18n/server';
import { AUCTION_SORTS, DEFAULT_AUCTION_SORT, auctionCategories } from '@bikia/catalog/auctions';
import { listAuctions } from '@/lib/auctions/backend';
import FlairButton from '@bikia/ui/FlairButton';
import NavForm from '../shared/NavForm';
import CreateAuctionButton from './CreateAuctionButton';
import AuctionResults from './AuctionResults';
import AuctionSkeletons from './AuctionSkeletons';
import RefreshGate from '@/components/shared/RefreshGate';
import styles from './auctions.module.css';

const FILTER_STATES = ['live', 'upcoming', 'ended'];
const SORT_KEY = { ending: 'auc.sort.ending', newest: 'auc.sort.newest', 'price-asc': 'auc.sort.priceAsc', 'price-desc': 'auc.sort.priceDesc' };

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

export default async function AuctionsPage({ filters }) {
  const t = await getT();
  const lang = await getLang();
  const viewer = await getViewerIds();
  const allAuctions = await listAuctions();
  const publicAuctions = allAuctions.filter((auction) => {
    if (viewer.companyId && auction.sellerCompanyId && String(auction.sellerCompanyId) === viewer.companyId) return false;
    if (viewer.userId && auction.creatorId && String(auction.creatorId) === viewer.userId) return false;
    return true;
  });
  const categories = auctionCategories(publicAuctions);
  const filtered = Boolean(filters.state || filters.category || filters.sort !== DEFAULT_AUCTION_SORT);

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>
            {t('auctions.title')
              .split(' ')
              .map((word, i) =>
                i === 0 ? (
                  word + ' '
                ) : (
                  <span key={i} className={styles.highlight}>
                    {word}
                  </span>
                ),
              )}
          </h1>
          <p className={styles.sub}>{t('auctions.sub')}</p>
        </div>
        <CreateAuctionButton className={styles.createBtn} />
      </header>

      <NavForm className={styles.toolbar} action="/auctions" logName="auctions.filters" key={JSON.stringify(filters)}>
        <div className={styles.fGroup}>
          <label className={styles.fLabel} htmlFor="auc-state">
            {t('auc.filter.state')}
          </label>
          <div className={styles.selectWrap}>
            <select id="auc-state" name="state" className={styles.field} defaultValue={filters.state}>
              <option value="">{t('auc.filter.any')}</option>
              {FILTER_STATES.map((state) => (
                <option key={state} value={state}>
                  {t(`auc.state.${state}`)}
                </option>
              ))}
            </select>
            <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>
        <div className={styles.fGroup}>
          <label className={styles.fLabel} htmlFor="auc-category">
            {t('auc.filter.category')}
          </label>
          <div className={styles.selectWrap}>
            <select id="auc-category" name="category" className={styles.field} defaultValue={filters.category}>
              <option value="">{t('auc.filter.any')}</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>
        <div className={styles.fGroup}>
          <label className={styles.fLabel} htmlFor="auc-sort">
            {t('auc.filter.sort')}
          </label>
          <div className={styles.selectWrap}>
            <select id="auc-sort" name="sort" className={styles.field} defaultValue={filters.sort}>
              {AUCTION_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {t(SORT_KEY[sort])}
                </option>
              ))}
            </select>
            <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>
        <div className={styles.toolbarActions}>
          <FlairButton type="submit" className={styles.applyBtn}>
            {t('auc.filter.apply')}
          </FlairButton>
          <Link href="/auctions" className={styles.clear}>
            {t('auc.filter.clear')}
          </Link>
        </div>
      </NavForm>

      <Suspense fallback={<AuctionSkeletons count={6} />}>
        <RefreshGate fallback={<AuctionSkeletons count={6} />}>
          <AuctionResults filters={filters} t={t} lang={lang} filtered={filtered} viewer={viewer} />
        </RefreshGate>
      </Suspense>
    </main>
  );
}
