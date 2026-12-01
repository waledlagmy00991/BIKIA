'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLoginGate } from '@/components/auth/LoginGate';
import { useCompanyVerified } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { calculateAuctionDeposit, nextBid } from '@bikia/catalog/auctions';
import { auctionAction } from '@/api/auctions';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './AuctionBidAction.module.css';

export default function AuctionBidAction({ auction, viewerDeposit }) {
  const { t: translate, lang } = usePreferences();
  const gate = useLoginGate();
  const verification = useCompanyVerified();
  const router = useRouter();
  const depositAmount = calculateAuctionDeposit(auction);
  const minimumBid = nextBid(auction);
  const money = (value) => Number(value).toLocaleString(lang);
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositPaid, setDepositPaid] = useState(viewerDeposit?.status === 'held');
  const [amount, setAmount] = useState(String(minimumBid));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const panelRef = useRef(null);

  useEffect(() => {
    setDepositPaid(viewerDeposit?.status === 'held');
    setAmount(String(minimumBid));
  }, [minimumBid, viewerDeposit?.status]);

  useEffect(() => {
    if (!depositOpen) return undefined;

    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    panel?.querySelector('button, input')?.focus();

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setDepositOpen(false);
    };

    const bodyStyle = document.body.style;
    const previousOverflow = bodyStyle.overflow;
    bodyStyle.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      bodyStyle.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [depositOpen]);

  const unverified = verification.status === 'done' && !verification.verified;

  const openDeposit = () => {
    if (!gate || !gate.requireLogin('bid')) return;
    if (unverified) return;
    if (viewerDeposit?.status === 'forfeited') {
      setError('depositForfeited');
      return;
    }
    setError('');
    setMessage('');
    setDepositPaid(viewerDeposit?.status === 'held');
    setAmount(String(minimumBid));
    setDepositOpen(true);
  };

  const closeDeposit = () => {
    if (busy) return;
    setDepositOpen(false);
  };

  const confirmDeposit = async () => {
    setBusy(true);
    setError('');
    try {
      await auctionAction(auction.id, { action: 'deposit' });
      setDepositPaid(true);
      router.refresh();
    } catch (err) {
      setError(err?.data?.code ?? 'unavailable');
    } finally {
      setBusy(false);
    }
  };

  const submitBid = async () => {
    setBusy(true);
    setError('');
    try {
      const body = await auctionAction(auction.id, {
        action: 'bid',
        amount: Number(amount),
      });
      setMessage(body?.data?.extended ? 'extended' : 'placed');
      setDepositOpen(false);
      router.refresh();
    } catch (err) {
      setError(err?.data?.code ?? 'unavailable');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <span title={unverified ? translate('auc.lockedVerification') : undefined} style={{ display: 'inline-flex' }}>
        <FlairButton type="button" className={styles.bidButton} onClick={openDeposit} disabled={unverified}>
          {translate('auc.bidNow')}
        </FlairButton>
      </span>
      {depositPaid && (
        <p className={styles.depositStatus} role="status">
          {translate('auc.deposit.paid')}
        </p>
      )}
      {message && (
        <p className={styles.notice} role="status">
          {translate(`auc.bid.${message}`)}
        </p>
      )}
      {error && !depositOpen && (
        <p className={styles.error} role="alert">
          {translate(`auc.bid.err.${error}`)}
        </p>
      )}
      {depositOpen && (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="auction-deposit-title" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeposit(); }}>
          <div className={styles.depositPanel} ref={panelRef}>
            <span className={styles.depositIcon} aria-hidden>
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="6" width="18" height="13" rx="3" />
                <path d="M3 10h18M7 15h3" />
              </svg>
            </span>
            <h2 id="auction-deposit-title">{translate(depositPaid ? 'auc.bid.title' : 'auc.deposit.title')}</h2>
            <p className={styles.depositItem}>{auction.title}</p>
            {!depositPaid && (
              <div className={styles.depositAmount}>
                <span>{translate('auc.deposit.amount')}</span>
                <strong>
                  {money(depositAmount)} {translate('auc.unit.egp')}
                </strong>
              </div>
            )}
            {depositPaid ? (
              <>
                <label className={styles.bidField} htmlFor="auction-bid-amount">
                  <span>{translate('auc.bid.amount')}</span>
                  <input id="auction-bid-amount" type="number" inputMode="numeric" min={minimumBid} step={auction.increment} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy} />
                </label>
                <p className={styles.depositNote}>
                  {translate('auc.bid.minimum')}: {money(minimumBid)} {translate('auc.unit.egp')}
                </p>
                <p className={styles.depositNote}>{translate('auc.bid.extensionNote')}</p>
              </>
            ) : (
              <>
                <p className={styles.depositText}>{translate('auc.deposit.required')}</p>
                <p className={styles.depositNote}>{translate('auc.deposit.note')}</p>
              </>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {translate(`auc.bid.err.${error}`)}
              </p>
            )}
            <div className={styles.depositActions}>
              {depositPaid ? (
                <FlairButton type="button" className={styles.dialogButton} disabled={busy} onClick={submitBid}>
                  {translate('auc.bid.submit')}
                </FlairButton>
              ) : (
                <FlairButton type="button" className={styles.dialogButton} disabled={busy} onClick={confirmDeposit}>
                  {translate('auc.deposit.pay')}
                </FlairButton>
              )}
              <FlairButton type="button" className={styles.dialogButton} disabled={busy} onClick={closeDeposit}>
                {translate(depositPaid ? 'auc.deposit.close' : 'auc.deposit.cancel')}
              </FlairButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
