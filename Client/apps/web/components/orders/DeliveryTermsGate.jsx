'use client';

import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { Modal } from '@/components/dashboard/seller/Feedback';
import feedbackStyles from '@/components/dashboard/seller/Feedback.module.css';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './DeliveryTermsGate.module.css';

export default function DeliveryTermsGate({ open, busy = false, confirmLabel, onConfirm, onClose, receipt = null, formatMoney }) {
  const { t } = usePreferences();
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (open) setAgreed(false);
  }, [open]);

  if (!open) return null;

  const money = formatMoney ?? ((value) => Number(value ?? 0).toLocaleString());
  const showReceipt = receipt && Number.isFinite(Number(receipt.total));

  return (
    <Modal
      title={t('orders.terms.title')}
      onClose={onClose}
      closeLabel={t('orders.terms.cancel')}
      footer={
        <>
          <button type="button" className={feedbackStyles.btn} onClick={onClose} disabled={busy}>
            {t('orders.terms.cancel')}
          </button>
          <FlairButton
            type="button"
            className={feedbackStyles.btn}
            disabled={!agreed || busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </FlairButton>
        </>
      }
    >
      {showReceipt && (
        <div className={styles.receipt} aria-label={t('orders.receipt.title')}>
          <p className={styles.receiptTitle}>{t('orders.receipt.title')}</p>
          <div className={styles.receiptRow}>
            <span>{t('orders.receipt.product')}</span>
            <b>{money(receipt.product)}</b>
          </div>
          {Number(receipt.shippingAmount) > 0 && (
            <>
              <div className={styles.receiptRow}>
                <span>{t('orders.receipt.shipping')}</span>
                <b>{money(receipt.shippingAmount)}</b>
              </div>
              {Number(receipt.bundles) > 0 && Number(receipt.bundlePrice) > 0 && (
                <div className={styles.receiptCalc}>
                  {money(receipt.bundlePrice)} × {receipt.bundles}
                </div>
              )}
            </>
          )}
          <div className={styles.receiptTotal}>
            <span>{t('orders.receipt.total')}</span>
            <b>{money(receipt.total)}</b>
          </div>
        </div>
      )}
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
    </Modal>
  );
}
