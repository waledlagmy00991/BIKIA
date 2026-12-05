'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  auctionOutcome,
  auctionSellerChoices,
  auctionSellerDecision,
  auctionState,
  auctionViewerDeposit,
  auctionViewerSettlement,
  isActive,
  nextBid,
  publicAuction,
  rankAuctionParticipants,
} from '@bikia/catalog/auctions';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getSessionUser } from '@/lib/auth/client';
import { getInspections } from '@/api/inspections';
import AuctionBidAction from './AuctionBidAction';
import AuctionInspectionAction from './AuctionInspectionAction';
import AuctionSellerChoices from './AuctionSellerChoices';
import AuctionSettlementAction from './AuctionSettlementAction';
import AuctionCountdown from '../AuctionCountdown';
import sharedStyles from '../auctions.module.css';
import styles from './AuctionDetails.module.css';

const CONDITIONS = ['new', 'used', 'scrap'];

function formatDateTime(lang, value) {
  const parsed = Date.parse(value ?? '');
  if (!Number.isFinite(parsed)) return '—';
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(parsed));
}

function inspectionFrom(payload) {
  const data = payload?.data ?? payload;
  const raw = Array.isArray(data) ? data[0] : (data?.inspection ?? data);
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: raw.id,
    ...(raw.listingId ? { listingId: raw.listingId } : {}),
    ...(raw.auctionId ? { auctionId: raw.auctionId } : {}),
    fee: raw.fee,
    status: raw.status,
    requestedAt: raw.requestedAt,
    paidAt: raw.paidAt,
    completedAt: raw.completedAt,
  };
}

export default function AuctionDetails({ auction }) {
  const { t, lang } = usePreferences();
  const [viewer, setViewer] = useState(null);
  const state = auctionState(auction);

  useEffect(() => {
    const sessionUser = getSessionUser();
    const rawId = sessionUser?.userId;
    if (rawId == null) return undefined;
    const viewerId = String(rawId);
    const viewerCompanyId = String(sessionUser?.companyId ?? rawId);
    let alive = true;
    setViewer({
      deposit: auctionViewerDeposit(auction, viewerCompanyId),
      settlement: auctionViewerSettlement(auction, viewerCompanyId),
      inspection: null,
      sellerDecision: auctionSellerDecision(auction, viewerId),
      canChooseSellerAction: auctionSellerChoices(auction, viewerId),
    });
    getInspections({ auctionId: auction.id })
      .then((payload) => {
        if (alive) setViewer((current) => (current ? { ...current, inspection: inspectionFrom(payload) } : current));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [auction]);

  const viewerDeposit = viewer?.deposit ?? null;
  const viewerSettlement = viewer?.settlement ?? null;
  const viewerInspection = viewer?.inspection ?? null;
  const sellerDecision = viewer?.sellerDecision ?? null;
  const canChooseSellerAction = viewer?.canChooseSellerAction ?? false;
  const sellerAuction = canChooseSellerAction || sellerDecision ? publicAuction(auction) : null;

  const money = (value) => Number(value).toLocaleString(lang);
  const ranking = rankAuctionParticipants(auction);
  const active = isActive(state);
  const outcome = auctionOutcome(auction);
  const visibleAuction = publicAuction(auction);
  const condition = CONDITIONS.includes(auction.condition) ? t(`listings.cond.${auction.condition}`) : auction.condition;
  const startsOn = formatDateTime(lang, auction.startAt);
  const endsOn = formatDateTime(lang, auction.endAt);
  const listing = auction.listing ?? auction;
  const shipValue = String(listing.shippingResponsibility ?? '').toLowerCase();
  const shipLabel = ['seller', 'buyer', 'platform'].includes(shipValue) ? t(`listings.new.ship.${shipValue}`) : '';
  const rawSpecs = listing.specification ?? listing.specifications;
  const specText = typeof rawSpecs === 'string'
    ? rawSpecs
    : rawSpecs && typeof rawSpecs === 'object' && !Array.isArray(rawSpecs)
      ? (rawSpecs.text?.trim() || Object.entries(rawSpecs).filter(([, v]) => v != null && String(v).trim() !== '').map(([k, v]) => `${k}: ${v}`).join(' · '))
      : '';
  const extraFacts = [
    [t('listings.new.f.shippingResponsibility'), shipLabel],
    [t('listings.new.f.unit'), listing.unit],
    [t('listings.new.f.specification'), specText],
  ].filter(([, value]) => value);
  const facts = [
    [t('auc.details.type'), t('auc.details.typeValue')],
    [t('auc.details.seller'), auction.sellerCompany],
    [t('auc.details.lot'), t('auc.details.lotValue')],
    [t('listings.filter.condition'), condition],
    [t('auc.details.startsAt'), startsOn],
    [t('auc.details.endsAt'), endsOn],
    [t('auc.startingPrice'), `${money(auction.startingPrice)} ${t('auc.unit.egp')}`],
    [t('auc.details.increment'), `${money(auction.increment)} ${t('auc.unit.egp')}`],
    ...extraFacts,
  ];
  const soldAmount = auction.settlement?.soldAmount ?? auction.currentBid;
  const soldLabel = auction.settlement?.status === 'second-offer-accepted' ? 'auc.outcome.soldFallback' : 'auc.outcome.sold';
  const outcomeLabel = outcome === 'sold'
    ? `${t(soldLabel)} ${money(soldAmount)} ${t('auc.unit.egp')}`
    : outcome === 'awaiting-payment'
      ? t('auc.settlement.awaiting')
      : outcome === 'second-offer'
        ? t('auc.settlement.secondOffer')
        : t('auc.outcome.unsold');
  const outcomeClass = outcome === 'sold'
    ? styles.outcomeSold
    : outcome === 'awaiting-payment' || outcome === 'second-offer'
      ? styles.outcomePending
      : styles.outcomeUnsold;

  return (
    <main className={sharedStyles.page}>
      <Link href="/auctions" className={styles.detailsBack}>
        ← {t('auctions.back')}
      </Link>
      <article className={styles.detailCard}>
        <div className={styles.detailMedia}>
          {auction.image ? <img src={auction.image} alt={auction.title} /> : <span className={sharedStyles.noImage}>{t('auc.noImage')}</span>}
          <span className={`${sharedStyles.badge} ${sharedStyles[state]}`}>{t(`auc.state.${state}`)}</span>
        </div>

        <div className={styles.detailBody}>
          <span className={sharedStyles.cat}>{auction.category}</span>
          <h1 className={sharedStyles.title}>{auction.title}</h1>
          <p className={styles.detailMeta}>
            {auction.location} · {auction.quantity} {auction.unit}
          </p>
          <div className={styles.detailPrice}>
            <span>{t('auc.currentBid')}</span>
            <strong>
              {money(auction.currentBid)} {t('auc.unit.egp')}
            </strong>
            <div className={styles.bidSummary}>
              <small>
                {t('auc.details.companies')}: {visibleAuction.participantCount ?? ranking.length}
              </small>
              {active && (
                <small>
                  {t('auc.minBid')}: {money(nextBid(auction))} {t('auc.unit.egp')}
                </small>
              )}
            </div>
          </div>
          <AuctionCountdown auction={visibleAuction} state={state} endsOn={endsOn} />
          <dl className={styles.detailFacts}>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {auction.description && (
            <section className={styles.detailSection}>
              <h2>{t('auc.details.description')}</h2>
              <p>{auction.description}</p>
            </section>
          )}
          {auction.quantityNotes && (
            <section className={styles.detailSection}>
              <h2>{t('auc.details.notes')}</h2>
              <p>{auction.quantityNotes}</p>
            </section>
          )}
          {listing.storageRequirements && (
            <section className={styles.detailSection}>
              <h2>{t('listings.edit.storageRequirements')}</h2>
              <p>{listing.storageRequirements}</p>
            </section>
          )}
          {listing.defects && (
            <section className={styles.detailSection}>
              <h2>{t('listings.edit.defects')}</h2>
              <p>{listing.defects}</p>
            </section>
          )}
          {(state === 'upcoming' || active) && (
            <div className={styles.detailActions}>
              <div className={styles.actionSlot}>
                <AuctionInspectionAction auction={visibleAuction} viewerInspection={viewerInspection} />
              </div>
              <div className={styles.actionSlot}>
                <AuctionBidAction auction={visibleAuction} viewerDeposit={viewerDeposit} canBid={active} />
              </div>
            </div>
          )}
          {viewerSettlement && <AuctionSettlementAction auction={visibleAuction} viewer={viewerSettlement} />}
        </div>
      </article>

      {outcome !== 'open' && (
        <div className={`${styles.outcome} ${outcomeClass}`}>
          <strong>{outcomeLabel}</strong>
        </div>
      )}
      {(canChooseSellerAction || sellerDecision) && <AuctionSellerChoices auction={sellerAuction} decision={sellerDecision} canChoose={canChooseSellerAction} />}
    </main>
  );
}
