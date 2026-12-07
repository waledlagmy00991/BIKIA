'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AUCTION_SORTS, DEFAULT_AUCTION_SORT, auctionCategories } from '@bikia/catalog/auctions';
import { listPublicAuctions } from '@/lib/auctions/public';
import { getSessionUser } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { notifyDataRefreshEnd } from '@/lib/data-refresh';
import FlairButton from '@bikia/ui/FlairButton';
import NavForm from '../shared/NavForm';
import CreateAuctionButton from './CreateAuctionButton';
import AuctionResults from './AuctionResults';
import AuctionSkeletons from './AuctionSkeletons';
import RefreshGate from '@/components/shared/RefreshGate';
import styles from './auctions.module.css';

const FILTER_STATES = ['live', 'upcoming', 'ended'];
const SORT_KEY = { ending: 'auc.sort.ending', newest: 'auc.sort.newest', 'price-asc': 'auc.sort.priceAsc', 'price-desc': 'auc.sort.priceDesc' };

function getViewerIds() {
  const user = getSessionUser();
  return {
    userId: user?.userId != null ? String(user.userId) : user?.sub != null ? String(user.sub) : null,
    companyId: user?.companyId != null ? String(user.companyId) : null,
  };
}

export default function AuctionsPage({ filters }) {
  const { t, lang } = usePreferences();
  const [auctions, setAuctions] = useState(null);
  const viewer = useMemo(getViewerIds, []);

  useEffect(() => {
    let live = true;
    listPublicAuctions()
      .then((items) => {
        if (live) setAuctions(items);
      })
      .catch(() => {
        if (live) setAuctions([]);
      })
      .finally(() => {
        if (live) notifyDataRefreshEnd();
      });
    return () => {
      live = false;
    };
  }, []);

  const publicAuctions = useMemo(() => {
    if (!auctions) return [];
    return auctions.filter((auction) => {
      if (viewer.companyId && auction.sellerCompanyId && String(auction.sellerCompanyId) === viewer.companyId) return false;
      if (viewer.userId && auction.creatorId && String(auction.creatorId) === viewer.userId) return false;
      return true;
    });
  }, [auctions, viewer]);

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

      <RefreshGate fallback={<AuctionSkeletons count={6} />}>
        {auctions === null ? (
          <AuctionSkeletons count={6} />
        ) : (
          <AuctionResults filters={filters} t={t} lang={lang} filtered={filtered} viewer={viewer} all={publicAuctions} />
        )}
      </RefreshGate>
    </main>
  );
}
