'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { auctionAction } from '@/api/auctions';
import styles from './AuctionSellerChoices.module.css';

export default function AuctionWinnerDecision({ auction, canDecide }) {
  const { t, lang } = usePreferences();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const decision = auction?.sellerDecision;

  if (!canDecide || !decision) return null;

  const pending = decision.status === 'PENDING';
  const hasSecondBidderOffer = decision.status === 'REJECTED' && Boolean(decision.offeredToBidId);
  const secondBidderPaid = hasSecondBidderOffer && auction.status === 'SOLD';
  const secondBidderExpired = hasSecondBidderOffer && auction.status === 'NO_SALE';
  const secondBidderPending = hasSecondBidderOffer && auction.status === 'OFFERED_TO_SECOND_BIDDER';
  const title = pending
    ? 'auc.offer.pendingTitle'
    : decision.status === 'APPROVED'
      ? 'auc.offer.approvedTitle'
      : secondBidderPaid
        ? 'auc.offer.rejectedSoldTitle'
      : secondBidderExpired
        ? 'auc.offer.rejectedExpiredTitle'
      : secondBidderPending
        ? 'auc.offer.rejectedTitle'
        : 'auc.offer.rejectedNoSecondTitle';
  const description = pending
    ? 'auc.offer.pendingText'
    : decision.status === 'APPROVED'
      ? 'auc.offer.approvedText'
      : secondBidderPaid
        ? 'auc.offer.rejectedSoldText'
      : secondBidderExpired
        ? 'auc.offer.rejectedExpiredText'
      : secondBidderPending
        ? 'auc.offer.rejectedText'
        : 'auc.offer.rejectedNoSecondText';
  const offerBid = decision.status === 'REJECTED' ? auction.rejectedBid : auction.winnerBid;
  const amount = offerBid?.amount;
  const bidder = offerBid?.company?.name;
  const formattedAmount = amount == null ? '—' : Number(amount).toLocaleString(lang);

  const choose = async (choice) => {
    if (busy || !pending) return;
    setBusy(choice);
    setError('');
    try {
      await auctionAction(auction.id, { action: 'seller-decision', decision: choice });
      router.refresh();
    } catch (err) {
      setError(err?.data?.code ?? 'unavailable');
    } finally {
      setBusy('');
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="auction-winner-decision-title">
      <div className={styles.copy}>
        <span className={styles.eyebrow}>{t('auc.offer.eyebrow')}</span>
        <h2 id="auction-winner-decision-title">{t(title)}</h2>
        <p>{t(description)}</p>
        {bidder && <p>{t('auc.offer.bidder')}: {bidder}</p>}
        {amount != null && <strong>{formattedAmount} {t('auc.unit.egp')}</strong>}
      </div>
      {pending && (
        <div className={styles.actions}>
          <FlairButton type="button" className={styles.action} disabled={Boolean(busy)} onClick={() => choose('approve')}>
            {busy === 'approve' ? t('auc.offer.busy') : t('auc.offer.approve')}
          </FlairButton>
          <FlairButton type="button" className={styles.action} disabled={Boolean(busy)} onClick={() => choose('reject')}>
            {busy === 'reject' ? t('auc.offer.busy') : t('auc.offer.reject')}
          </FlairButton>
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {t(`auc.offer.err.${error}`)}
        </p>
      )}
    </section>
  );
}
