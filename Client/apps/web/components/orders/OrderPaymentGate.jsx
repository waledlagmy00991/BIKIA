'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import PaymentReceipt from '@/components/payments/PaymentReceipt';
import receiptStyles from '@/components/payments/PaymentReceipt.module.css';
import FlairButton from '@bikia/ui/FlairButton';
import { purchaseRequestAction, getPurchasePayQuote } from '@/api/purchaseRequests';
import { auctionAction, getAuctionPayQuote } from '@/api/auctions';
import AddressPicker from './AddressPicker';
import styles from './OrderPaymentGate.module.css';

const money = (value, locale) =>
  `${Number(value ?? 0).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 2 })}`;

export default function OrderPaymentGate({
  open,
  kind = 'purchase',
  id,
  title = '',
  partyName = '',
  fallbackAmount = 0,
  platformShips: platformShipsProp = null,
  onClose,
  onPaid,
}) {
  const { t, lang } = usePreferences();
  const [agreed, setAgreed] = useState(false);
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [insufficient, setInsufficient] = useState(false);
  const [addressId, setAddressId] = useState('');
  const [quote, setQuote] = useState(null);

  const platformShips = (platformShipsProp ?? quote?.platformShips) === true;

  useEffect(() => {
    if (!open) return;
    setAgreed(false);
    setPaid(false);
    setError('');
    setInsufficient(false);
    setAddressId('');
    setQuote(null);
  }, [open, id]);

  useEffect(() => {
    if (!open || !id) return undefined;
    let alive = true;
    const request = kind === 'auction'
      ? getAuctionPayQuote(id, addressId || undefined)
      : getPurchasePayQuote(id, addressId || undefined);
    request
      .then((res) => {
        if (alive) setQuote(res?.data ?? null);
      })
      .catch(() => {
        if (alive) setQuote(null);
      });
    return () => {
      alive = false;
    };
  }, [open, id, kind, addressId]);

  if (!open) return null;

  const total = Number(quote?.total ?? fallbackAmount ?? 0);
  const receiptData = {
    transactionId: id,
    title: title || t('orders.receipt.title'),
    partyLabel: t('orders.receipt.seller'),
    partyName: partyName || '—',
    method: t('orders.receipt.method'),
    date: new Date(),
    amount: total,
    currency: 'EGP',
  };

  const breakdown = quote
    ? {
        product: `${money(quote.productAmount, lang)} EGP`,
        shipping: `${money(quote.shippingAmount, lang)} EGP`,
        shippingHint:
          Number(quote.shippingAmount) > 0 && Number(quote.bundles) > 0 && Number(quote.bundlePrice) > 0
            ? `${money(quote.bundlePrice, lang)} × ${quote.bundles}`
            : '',
      }
    : null;

  const pay = async () => {
    setBusy(true);
    setError('');
    setInsufficient(false);
    try {
      if (kind === 'auction') {
        await auctionAction(id, {
          action: 'pay',
          ...(platformShips && addressId ? { addressId } : {}),
        });
      } else {
        await purchaseRequestAction({
          action: 'pay',
          requestId: id,
          ...(platformShips && addressId ? { addressId } : {}),
        });
      }
      setPaid(true);
    } catch (err) {
      if (err?.data?.code === 'insufficientBalance' || /BAME|enough/i.test(err?.message ?? '')) {
        setInsufficient(true);
      } else {
        setError(err?.data?.code ? t(`orders.err.${err.data.code}`) : err?.message || t('orders.err.unavailableService'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDone = () => {
    onClose?.();
    onPaid?.();
  };

  return (
    <PaymentReceipt
      data={receiptData}
      lang={lang}
      onClose={onClose}
      showClose
      compact
      hidePaper={!agreed}
      hideCard={!agreed}
      stamp={paid}
      breakdown={breakdown}
      busy={busy}
      actions={
        <div className={styles.gateBody}>
          {!agreed && !paid && (
            <div className={styles.termsCard}>
              <div className={styles.terms}>
                <p>{t('orders.terms.body1')}</p>
                <p>{t('orders.terms.body2')}</p>
              </div>
              <label className={styles.agree}>
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                />
                <span>{t('orders.terms.agree')}</span>
              </label>
            </div>
          )}
          {agreed && platformShips && (
            <div className={styles.addressSlot}>
              <AddressPicker enabled value={addressId} onChange={setAddressId} t={t} />
            </div>
          )}
          {error && <p className={styles.actionError} role="alert">{error}</p>}
          {insufficient && (
            <p className={styles.actionError} role="alert">
              {t('orders.err.insufficientBalance')}{' '}
              <Link href="/dashboard?section=wallet" className={styles.walletLink}>
                {t('orders.err.topUp')}
              </Link>
            </p>
          )}
          <div className={`${receiptStyles.actions} ${styles.gateActions}`}>
            {!paid ? (
              <>
                <button type="button" className={receiptStyles.ghostBtn} onClick={onClose} disabled={busy}>
                  {t('orders.terms.cancel')}
                </button>
                <FlairButton
                  type="button"
                  className={receiptStyles.primaryBtn}
                  disabled={!agreed || busy || (platformShips && !addressId)}
                  onClick={pay}
                >
                  {busy ? t('orders.terms.confirm') : t('orders.pay')}
                </FlairButton>
              </>
            ) : (
              <button type="button" className={receiptStyles.primaryBtn} onClick={handleDone}>
                {t('orders.receipt.done')}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
