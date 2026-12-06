'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { deleteListing } from '@/api/listings';
import { ensureAccessToken } from '@/api/client';
import { createPurchaseRequest } from '@/api/purchaseRequests';
import { requestInspection as requestInspectionApi } from '@/api/inspections';
import { getSessionUser, useCompanyVerified } from '@/lib/auth/client';
import { useLoginGate } from '@/components/auth/LoginGate';
import { useVerificationGate } from '@/components/auth/VerificationGate';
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

function canViewerManageListing(viewer, listing) {
  if (!viewer || !listing) return false;
  const status = String(listing.status ?? '').toUpperCase();
  if (status === 'SOLD' || status === 'ARCHIVED') return false;
  const creatorId = String(listing.createdById ?? listing.ownerId ?? listing.sellerId ?? '');
  if (creatorId && String(viewer.id ?? viewer.userId ?? '') === creatorId) return true;
  const viewerCompany = String(viewer.companyId ?? '');
  const listingCompany = String(listing.companyId ?? '');
  if (!viewerCompany || !listingCompany || viewerCompany !== listingCompany) return false;
  const roles = Array.isArray(viewer.roles) ? viewer.roles : [];
  return roles.some((role) => ['OWNER', 'ADMIN'].includes(String(role ?? '').toUpperCase()));
}

export default function ListingActions({ listing, viewerInspection }) {
  const { t } = usePreferences();
  const gate = useLoginGate();
  const vgate = useVerificationGate();
  const verification = useCompanyVerified();
  const router = useRouter();
  const [viewer, setViewer] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [buyOpen, setBuyOpen] = useState(false);
  const [buyState, setBuyState] = useState('idle');
  const [buyError, setBuyError] = useState('');
  const isFixed = String(listing.quantityMode ?? listing.type ?? '').toLowerCase() === 'fixed';
  const availableQuantity = toNumber(listing.quantity);
  const minimumOrder = isFixed && availableQuantity > 0 ? availableQuantity : toNumber(listing.minimumOrder) || 1;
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
    if (unverified) {
      vgate?.requireVerification();
      return;
    }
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
      const code = err?.data?.code ??
        (String(err?.message ?? '').includes('BAME') ? 'insufficientBalance' : 'unavailableService');
      return { ok: false, code };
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
      if (err?.data?.code === 'auth' || err?.status === 401) {
        setBuyOpen(false);
        gate?.requireLogin?.('buy');
        return;
      }
      setBuyError(err?.data?.code ? t(`orders.err.${err.data.code}`) : err?.message || t('orders.err.unavailableService'));
      setBuyState('idle');
    }
  };

  useEffect(() => {
    let alive = true;
    const syncViewer = async () => {
      let user = getSessionUser();
      if (!user) {
        await ensureAccessToken();
        user = getSessionUser();
      }
      if (alive) setViewer(user);
    };
    syncViewer();
    window.addEventListener('bikia-auth-change', syncViewer);
    return () => {
      alive = false;
      window.removeEventListener('bikia-auth-change', syncViewer);
    };
  }, []);

  const canManage = canViewerManageListing(viewer, listing);
  const isSold = String(listing.status ?? '').toUpperCase() === 'SOLD';

  const confirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteListing(String(listing.id));
      logAction('listings.delete', { id: String(listing.id) });
      setDeleteOpen(false);
      router.push('/dashboard?section=listings');
      router.refresh();
    } catch (err) {
      setDeleteError(err?.message || t('listings.manage.deleteError'));
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!buyOpen && !deleteOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        if (buyOpen) closeBuy();
        else if (!deleting) setDeleteOpen(false);
      }
    };
    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.overflow = overflow;
    };
  }, [buyOpen, deleteOpen, deleting, closeBuy]);

  if (canManage) {
    return (
      <div className={styles.actionRow}>
        <FlairButton href={`/listings/${encodeURIComponent(listing.id)}/edit`} className={styles.buyBtn}>
          {t('listings.manage.edit')}
        </FlairButton>
        <FlairButton type="button" className={styles.deleteBtn} onClick={() => { setDeleteError(''); setDeleteOpen(true); }}>
          {t('listings.manage.delete')}
        </FlairButton>
        {deleteOpen && createPortal(
          <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="delete-listing-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setDeleteOpen(false); }}>
            <div className={styles.buyPanel}>
              <h2 id="delete-listing-title">{t('listings.manage.deleteTitle')}</h2>
              <p className={styles.buyDone}>{t('listings.manage.deleteText')}</p>
              {deleteError && <p className={styles.buyError}>{deleteError}</p>}
              <div className={styles.buyActions}>
                <FlairButton type="button" className={styles.deleteBtn} disabled={deleting} onClick={confirmDelete}>
                  {deleting ? t('listings.manage.deleting') : t('listings.manage.confirmDelete')}
                </FlairButton>
                <FlairButton type="button" className={styles.inspectBtn} disabled={deleting} onClick={() => setDeleteOpen(false)}>
                  {t('listings.manage.keep')}
                </FlairButton>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </div>
    );
  }

  if (isSold) {
    return (
      <div className={styles.actionRow}>
        <span className={styles.status}>{t('listings.manage.status.SOLD')}</span>
      </div>
    );
  }

  return (
    <div className={styles.actionRow}>
      <InspectionAction title={listing.title} inspection={viewerInspection} onRequest={requestInspection} />
      <span title={unverified ? t('listings.lockedVerification') : undefined} className={styles.buyWrap}>
        <FlairButton type="button" className={styles.buyBtn} onClick={openBuy} disabled={unverified}>
          {t('listings.buy')}
        </FlairButton>
      </span>
      {buyOpen && createPortal(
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
                  {t('listings.buy.total')}: <b>{estimatedTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {t('auc.unit.egp')}</b>
                </p>
                {buyError && <p className={styles.buyError}>{buyError}</p>}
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
        </div>,
        document.body,
      )}
    </div>
  );
}
