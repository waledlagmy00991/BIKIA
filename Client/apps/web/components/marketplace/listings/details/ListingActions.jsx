'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { createPurchaseRequest } from '@/api/purchaseRequests';
import { requestInspection as requestInspectionApi } from '@/api/inspections';
import { useCompanyVerified } from '@/lib/auth/client';
import { useLoginGate } from '@/components/auth/LoginGate';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import InspectionAction from '@/components/marketplace/shared/InspectionAction/InspectionAction';
import { logAction } from '@/lib/log';
import styles from './ListingDetails.module.css';

function toNumber(value) {
  const number = Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(number) ? number : 0;
}

function clampQuantity(value, minimum, maximum) {
  const wanted = toNumber(value) || minimum;
  if (wanted < minimum) return minimum;
  if (maximum > 0 && wanted > maximum) return maximum;
  return wanted;
}

export default function ListingActions({ listing, viewerInspection }) {
  const { t } = usePreferences();
  const gate = useLoginGate();
  const verification = useCompanyVerified();
  const router = useRouter();
  const [buyOpen, setBuyOpen] = useState(false);
  const [buyState, setBuyState] = useState('idle');
  const [buyError, setBuyError] = useState('');
  const minimumOrder = toNumber(listing.minimumOrder) || 1;
  const availableQuantity = toNumber(listing.quantity);
  const [quantity, setQuantity] = useState(String(minimumOrder));
  const [note, setNote] = useState('');
  const requestedQuantity = clampQuantity(quantity, minimumOrder, availableQuantity);
  const estimatedTotal = toNumber(listing.price) * requestedQuantity;

  const closeBuy = useCallback(() => {
    if (buyState === 'sending') return;
    setBuyOpen(false);
  }, [buyState]);

  const unverified = verification.status === 'done' && !verification.verified;

  const openBuy = () => {
    if (!gate || !gate.requireLogin('buy')) return;
    if (unverified) return;
    setQuantity(String(minimumOrder));
    setNote('');
    setBuyError('');
    setBuyState('idle');
    setBuyOpen(true);
  };

  const requestInspection = async () => {
    try {
      const payload = await requestInspectionApi({
        action: 'request',
        listingId: String(listing.id),
      });
      logAction('listings.inspectionRequest', { id: String(listing.id), fee: payload?.data?.fee });
      router.refresh();
      return { ok: true, inspection: payload?.data };
    } catch (err) {
      return { ok: false, code: err?.data?.code ?? 'unavailableService' };
    }
  };

  const confirmBuy = async (event) => {
    event.preventDefault();
    setBuyState('sending');
    setBuyError('');
    try {
      await createPurchaseRequest({
        listingId: String(listing.id),
        quantity: requestedQuantity,
        noteToSeller: note,
      });
      logAction('listings.purchaseRequest', { id: String(listing.id), quantity: requestedQuantity });
      setBuyState('sent');
    } catch (err) {
      setBuyError(err?.data?.code ?? 'unavailableService');
      setBuyState('idle');
    }
  };

  useEffect(() => {
    if (!buyOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeBuy();
    };
    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.overflow = overflow;
    };
  }, [buyOpen, closeBuy]);

  return (
    <div className={styles.actionRow}>
      <InspectionAction title={listing.title} inspection={viewerInspection} onRequest={requestInspection} />
      <span title={unverified ? t('listings.lockedVerification') : undefined} style={{ display: 'inline-flex' }}>
        <FlairButton type="button" className={styles.buyBtn} onClick={openBuy} disabled={unverified}>
          {t('listings.buy')}
        </FlairButton>
      </span>
      {buyOpen && (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="buy-title" onMouseDown={(event) => { if (event.target === event.currentTarget) closeBuy(); }}>
          <form className={styles.buyPanel} onSubmit={confirmBuy}>
            <h2 id="buy-title">{t('listings.buy.title')}</h2>
            <p className={styles.buyItem}>{listing.title}</p>
            {buyState === 'sent' ? (
              <p className={styles.buyDone} role="status">
                {t('orders.requestSent')}
              </p>
            ) : (
              <>
                <label className={styles.buyField}>
                  <span>{t('listings.buy.qty')}</span>
                  <input type="number" min={minimumOrder} max={availableQuantity || undefined} step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                </label>
                <label className={styles.buyField}>
                  <span>{t('orders.noteLabel')}</span>
                  <textarea maxLength="500" rows="3" placeholder={t('orders.notePlaceholder')} value={note} onChange={(event) => setNote(event.target.value)} />
                </label>
                <p className={styles.buyTotal}>
                  {t('listings.buy.total')}: <b>{estimatedTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} EGP</b>
                </p>
                {buyError && <p className={styles.buyError}>{t(`orders.err.${buyError}`)}</p>}
              </>
            )}
            <div className={styles.buyActions}>
              {buyState !== 'sent' && (
                <FlairButton type="submit" className={styles.buyBtn} disabled={buyState === 'sending'}>
                  {buyState === 'sending' ? t('orders.sending') : t('listings.buy.send')}
                </FlairButton>
              )}
              <FlairButton type="button" className={styles.inspectBtn} disabled={buyState === 'sending'} onClick={closeBuy}>
                {buyState === 'sent' ? t('listings.close') : t('listings.buy.cancel')}
              </FlairButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
