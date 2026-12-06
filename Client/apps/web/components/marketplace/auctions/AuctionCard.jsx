'use client';

import Link from 'next/link';
import { nextBid } from '@bikia/catalog/auctions';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import AuctionCountdown from './AuctionCountdown';
import styles from './auctions.module.css';

export default function AuctionCard({ auction, state, endsOn }) {
  const { t, lang } = usePreferences();
  const money = (value) => value == null || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString(lang);
  const href = `/auctions/${auction.id}`;
  const listingPublished = !auction.listingStatus || auction.listingStatus === 'PUBLISHED';

  return (
    <article className={styles.card}>
      <Link href={href} className={styles.cardHit} aria-label={`${t('auc.viewDetails')}: ${auction.title}`} />
      <div className={styles.media}>
        {auction.image ? <img src={auction.image} alt={auction.title} loading="lazy" /> : <span className={styles.noImage}>{t('auc.noImage')}</span>}
        <span className={`${styles.badge} ${styles[state]}`}>{t(`auc.state.${state}`)}</span>
      </div>

      <div className={styles.body}>
        <span className={styles.cat}>{auction.category}</span>
        <h3>{auction.title}</h3>
        <p className={styles.meta}>
          {auction.location} · {t('auc.form.quantity')}: {auction.quantity} {auction.unit}
        </p>
        {!listingPublished && (
          <p className={styles.reviewStatus}>
            {t('auc.details.listingStatus')}: {t(`listings.manage.status.${auction.listingStatus}`)}
          </p>
        )}
        {auction.sellerDecisionStatus === 'PENDING' && (
          <p className={styles.reviewStatus}>{t('auc.offer.dashboardPending')}</p>
        )}

        <div className={styles.priceRow}>
          <span>{t('auc.currentBid')}</span>
          <b>
            {money(auction.currentBid)} {t('auc.unit.egp')}
          </b>
        </div>

        <div className={styles.bidRow}>
          <span>
            {auction.bids} {t('auc.bids')}
          </span>
          <span>
            {t('auc.minBid')}: {money(nextBid(auction))}
          </span>
        </div>
        {listingPublished && <AuctionCountdown auction={auction} state={state} endsOn={endsOn} />}
        <Link href={href} className={styles.detailsLink}>
          {t('auc.viewDetails')} →
        </Link>
      </div>
    </article>
  );
}
