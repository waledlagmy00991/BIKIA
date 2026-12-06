'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useLoginGate } from '@/components/auth/LoginGate';
import { useVerificationGate } from '@/components/auth/VerificationGate';
import { useCompanyVerified } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { calculateAuctionDeposit, nextBid } from '@bikia/catalog/auctions';
import { auctionAction } from '@/api/auctions';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './AuctionBidAction.module.css';

export default function AuctionBidAction({
  auction,
  viewerDeposit,
  canBid = true,
  viewerMustWaitForOtherCompany = false,
}) {
  const { t: translate, lang } = usePreferences();
  const gate = useLoginGate();
  const vgate = useVerificationGate();
  const verification = useCompanyVerified();
  const router = useRouter();
  const depositAmount = calculateAuctionDeposit(auction);
  const minimumBid = nextBid(auction);
  const incrementStep = Number(auction.minimumBidIncrement);
  const bidRulesAvailable = Number.isFinite(minimumBid) && Number.isFinite(incrementStep) && incrementStep > 0;
  const money = (value) => value == null || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString(lang);
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositPaid, setDepositPaid] = useState(viewerDeposit?.status === 'held');
  const [amount, setAmount] = useState(bidRulesAvailable ? String(minimumBid) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [turnBlocked, setTurnBlocked] = useState(viewerMustWaitForOtherCompany);
  const panelRef = useRef(null);
  const canSubmitBid = canBid && !turnBlocked;

  useEffect(() => {
    if (viewerDeposit?.status === 'held') setDepositPaid(true);
    setAmount(bidRulesAvailable ? String(minimumBid) : '');
  }, [bidRulesAvailable, incrementStep, minimumBid, viewerDeposit?.status]);

  useEffect(() => {
    setTurnBlocked(viewerMustWaitForOtherCompany);
  }, [viewerMustWaitForOtherCompany]);

  useEffect(() => {
    if (!turnBlocked) return undefined;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, [router, turnBlocked]);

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
    if (unverified) {
      vgate?.requireVerification();
      return;
    }
    if (depositPaid && turnBlocked) return;
    if (viewerDeposit?.status === 'forfeited') {
      setError('depositForfeited');
      return;
    }
    setError('');
    setMessage('');
    setDepositPaid(viewerDeposit?.status === 'held');
    setAmount(bidRulesAvailable ? String(minimumBid) : '');
    setDepositOpen(true);
  };

  const closeDeposit = () => {
    if (busy) return;
    setDepositOpen(false);
  };

  const errorText = (value) => {
    if (!value) return '';
    if (value.startsWith('raw:')) return value.slice(4);
    return translate(`auc.bid.err.${value}`);
  };

  const handleApiError = (err) => {
    if (err?.data?.code === 'auth' || err?.status === 401) {
      setDepositOpen(false);
      gate?.requireLogin?.('bid');
      return;
    }
    if (err?.data?.code === 'insufficientBalance' || /BAME|enough/i.test(err?.message ?? '')) {
      setError('insufficientBalance');
      return;
    }
    if (err?.data?.code) setError(err.data.code);
    else if (err?.message && err.message !== 'Request failed') setError(`raw:${err.message}`);
    else setError('unavailable');
  };

  const confirmDeposit = async () => {
    setBusy(true);
    setError('');
    try {
      await auctionAction(auction.id, { action: 'deposit' });
      setDepositPaid(true);
      router.refresh();
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const stepBid = (direction) => {
    if (!bidRulesAvailable) return;
    setError('');
    const current = Number(amount);
    if (!Number.isFinite(current) || current < minimumBid) {
      setAmount(String(minimumBid));
      return;
    }
    const offset = Math.round((current - minimumBid) / incrementStep);
    const snapped = minimumBid + Math.max(0, offset + direction) * incrementStep;
    setAmount(String(Math.max(minimumBid, snapped)));
  };

  const submitBid = async () => {
    if (turnBlocked) {
      setError('turnRequired');
      return;
    }
    if (!bidRulesAvailable) {
      setError('incrementUnavailable');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) {
      setError('invalidAmount');
      return;
    }
    if (numericAmount < minimumBid) {
      setError('belowMinimum');
      return;
    }
    if (Math.abs((numericAmount - minimumBid) % incrementStep) > 1e-6) {
      setError('invalidStep');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body = await auctionAction(auction.id, {
        action: 'bid',
        amount: numericAmount,
      });
      setTurnBlocked(true);
      setMessage(body?.data?.extended ? 'extended' : 'placed');
      setDepositOpen(false);
      router.refresh();
    } catch (err) {
      handleApiError(err);
      if (err?.status === 400 || err?.status === 409) router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const canDecrease = Number.isFinite(Number(amount)) && Number(amount) > minimumBid;

  return (
    <>
      <span title={unverified ? translate('auc.lockedVerification') : undefined} className={styles.bidTriggerWrap}>
        <FlairButton
          type="button"
          className={`${styles.bidButton} ${turnBlocked && depositPaid ? styles.waitingBidButton : ''}`}
          onClick={openDeposit}
          disabled={unverified || (depositPaid && (!canBid || turnBlocked))}
        >
          {canSubmitBid
            ? translate('auc.bidNow')
            : turnBlocked && depositPaid
              ? <span className={styles.waitingLabel}>{translate('auc.bid.waitingForOtherCompany')}</span>
              : translate(depositPaid ? 'auc.deposit.paid' : 'auc.deposit.pay')}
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
      {depositPaid && canBid && turnBlocked && (
        <p className={styles.depositNote} role="status">
          {translate('auc.bid.err.turnRequired')}
        </p>
      )}
      {error && !depositOpen && (
        <p className={styles.error} role="alert">
          {errorText(error)}
        </p>
      )}
      {depositOpen && createPortal(
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="auction-deposit-title" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeposit(); }}>
          <div className={styles.depositPanel} ref={panelRef}>
            <span className={styles.depositIcon} aria-hidden>
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="6" width="18" height="13" rx="3" />
                <path d="M3 10h18M7 15h3" />
              </svg>
            </span>
            <h2 id="auction-deposit-title">{translate(depositPaid && canSubmitBid ? 'auc.bid.title' : 'auc.deposit.title')}</h2>
            <p className={styles.depositItem}>{auction.title}</p>
            {!depositPaid && (
              <div className={styles.depositAmount}>
                <span>{translate('auc.deposit.amount')}</span>
                <strong>
                  {money(depositAmount)} {translate('auc.unit.egp')}
                </strong>
              </div>
            )}
            {depositPaid && canSubmitBid ? (
              <>
                <label className={styles.bidField} htmlFor="auction-bid-amount">
                  <span>{translate('auc.bid.amount')}</span>
                  <div className={styles.bidStepper}>
                    <button type="button" className={styles.stepButton} aria-label={`-${money(incrementStep)}`} disabled={busy || !bidRulesAvailable || !canDecrease} onClick={() => stepBid(-1)}>
                      -
                    </button>
                    <input id="auction-bid-amount" type="number" inputMode="numeric" min={minimumBid ?? undefined} step={bidRulesAvailable ? incrementStep : undefined} value={amount} onChange={(event) => { setError(''); setAmount(event.target.value); }} disabled={busy || !bidRulesAvailable} />
                    <button type="button" className={`${styles.stepButton} ${styles.stepPlus}`} aria-label={`+${money(incrementStep)}`} disabled={busy || !bidRulesAvailable} onClick={() => stepBid(1)}>
                      +{money(incrementStep)}
                    </button>
                  </div>
                </label>
                <p className={styles.depositNote}>
                  {translate('auc.bid.minimum')}: {money(minimumBid)} {translate('auc.unit.egp')}
                  {' · '}
                  {translate('auc.bid.step')}: +{money(incrementStep)} {translate('auc.unit.egp')}
                </p>
                {!bidRulesAvailable && (
                  <p className={styles.error} role="alert">
                    {translate('auc.bid.err.incrementUnavailable')}
                  </p>
                )}
                <p className={styles.depositNote}>{translate('auc.bid.extensionNote')}</p>
              </>
            ) : depositPaid ? (
              <p className={styles.depositText}>{translate('auc.deposit.paid')}</p>
            ) : (
              <>
                <p className={styles.depositText}>{translate('auc.deposit.required')}</p>
                <p className={styles.depositNote}>{translate('auc.deposit.note')}</p>
              </>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {errorText(error)}
              </p>
            )}
            <div className={styles.depositActions}>
              {depositPaid && canSubmitBid ? (
                <FlairButton type="button" className={styles.dialogButton} disabled={busy || !bidRulesAvailable} onClick={submitBid}>
                  {translate('auc.bid.submit')}
                </FlairButton>
              ) : !depositPaid ? (
                <FlairButton type="button" className={styles.dialogButton} disabled={busy} onClick={confirmDeposit}>
                  {translate('auc.deposit.pay')}
                </FlairButton>
              ) : null}
              <FlairButton type="button" className={styles.dialogButton} disabled={busy} onClick={closeDeposit}>
                {translate(depositPaid ? 'auc.deposit.close' : 'auc.deposit.cancel')}
              </FlairButton>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
