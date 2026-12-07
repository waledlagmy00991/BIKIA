'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { auctionAction } from '@/api/auctions';
import FlairButton from '@bikia/ui/FlairButton';
import AddressPicker from '@/components/orders/AddressPicker';
import DeliveryTermsGate from '@/components/orders/DeliveryTermsGate';
import OrderPaymentGate from '@/components/orders/OrderPaymentGate';
import styles from './AuctionSettlementAction.module.css';

const pad = (value) => String(value).padStart(2, '0');

function remaining(milliseconds, translate) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;
  return `${hours}${translate('auc.h')} ${pad(minutes)}${translate('auc.m')} ${pad(seconds)}${translate('auc.s')}`;
}

export default function AuctionSettlementAction({ auction, viewer }) {
  const { t, lang } = usePreferences();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [addressId, setAddressId] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const platformShips = String(auction?.shippingResponsibility ?? '').toUpperCase() === 'PLATFORM';
  const needsAddress = platformShips && viewer?.role === 'second-bidder';
  const lastRefresh = useRef(0);
  const deadline = viewer?.deadline ? Date.parse(viewer.deadline) : null;
  const money = (value) => Number(value).toLocaleString(lang);

  useEffect(() => {
    if (!deadline) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (!deadline || now < deadline) return;
    if (Date.now() - lastRefresh.current < 3000) return;
    lastRefresh.current = Date.now();
    router.refresh();
  }, [deadline, now, router]);

  const runAction = async (action) => {
    setPendingAction(null);
    setBusy(true);
    setError('');
    try {
      await auctionAction(auction.id, {
        action,
        ...(needsAddress && addressId ? { addressId } : {}),
      });
      router.refresh();
    } catch (err) {
      if (err?.data?.code === 'auth' || err?.status === 401) {
        setError('auth');
      } else if (err?.data?.code === 'insufficientBalance' || /BAME|enough/i.test(err?.message ?? '')) {
        setError('insufficientBalance');
      } else {
        setError(err?.data?.code ?? 'unavailable');
      }
    } finally {
      setBusy(false);
    }
  };

  if (!viewer) return null;

  const completed = viewer.role === 'paid' || viewer.role === 'offer-accepted';
  const waitingForSeller = viewer.role === 'seller-review';
  const sellerRejected = [
    'seller-rejected',
    'seller-rejected-closed',
    'seller-rejected-expired',
    'seller-rejected-completed',
  ].includes(viewer.role);
  const title = waitingForSeller
    ? 'auc.settlement.reviewTitle'
    : viewer.role === 'seller-rejected-completed'
      ? 'auc.settlement.rejectedCompletedTitle'
      : viewer.role === 'seller-rejected-closed'
        ? 'auc.settlement.rejectedClosedTitle'
        : viewer.role === 'seller-rejected-expired'
          ? 'auc.settlement.rejectedExpiredTitle'
        : sellerRejected
      ? 'auc.settlement.rejectedTitle'
      : viewer.role === 'winner'
        ? 'auc.settlement.winnerTitle'
        : viewer.role === 'second-bidder'
          ? 'auc.settlement.offerTitle'
          : 'auc.settlement.completedTitle';
  const description = waitingForSeller
    ? 'auc.settlement.reviewText'
    : viewer.role === 'seller-rejected-completed'
      ? 'auc.settlement.rejectedCompletedText'
      : viewer.role === 'seller-rejected-closed'
        ? 'auc.settlement.rejectedClosedText'
        : viewer.role === 'seller-rejected-expired'
          ? 'auc.settlement.rejectedExpiredText'
        : sellerRejected
      ? 'auc.settlement.rejectedText'
      : viewer.role === 'winner'
        ? 'auc.settlement.winnerText'
        : viewer.role === 'second-bidder'
          ? 'auc.settlement.offerText'
          : viewer.role === 'paid'
            ? 'auc.settlement.paid'
            : 'auc.settlement.accepted';

  return (
    <section className={styles.settlement}>
      <div className={styles.heading}>
        <h2>{t(title)}</h2>
        <strong>
          {money(viewer.amount)} {t('auc.unit.egp')}
        </strong>
      </div>
      <p className={styles.description}>{t(description)}</p>
      {deadline && (
        <div className={styles.deadline}>
          <span>
            {t('auc.settlement.deadline')}: {new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(deadline))}
          </span>
          <b>{remaining(deadline - now, t)}</b>
        </div>
      )}
      {viewer.role === 'second-bidder' && <p className={styles.note}>{t('auc.settlement.noNewDeposit')}</p>}
      {needsAddress && deadline && deadline > now && (
        <AddressPicker enabled value={addressId} onChange={setAddressId} t={t} />
      )}
      {!completed && !waitingForSeller && !sellerRejected && deadline && deadline > now && (
        <FlairButton
          type="button"
          className={styles.action}
          disabled={busy || (needsAddress && !addressId)}
          onClick={() => (viewer.role === 'winner' ? setPayOpen(true) : setPendingAction('accept-offer'))}
        >
          {t(viewer.role === 'winner' ? 'auc.settlement.pay' : 'auc.settlement.accept')}
        </FlairButton>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {t(`auc.bid.err.${error}`)}
        </p>
      )}
      <DeliveryTermsGate
        open={pendingAction === 'accept-offer'}
        busy={busy}
        confirmLabel={t('auc.settlement.accept')}
        onConfirm={() => pendingAction && runAction(pendingAction)}
        onClose={() => setPendingAction(null)}
      />
      <OrderPaymentGate
        open={payOpen}
        kind="auction"
        id={auction.id}
        title={auction.title}
        partyName={auction.sellerCompany}
        fallbackAmount={viewer.amount}
        platformShips={platformShips}
        onClose={() => setPayOpen(false)}
        onPaid={() => router.refresh()}
      />
    </section>
  );
}
