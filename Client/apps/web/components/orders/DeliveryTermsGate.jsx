'use client';

import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { Modal } from '@/components/dashboard/seller/Feedback';
import feedbackStyles from '@/components/dashboard/seller/Feedback.module.css';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './DeliveryTermsGate.module.css';

export default function DeliveryTermsGate({ open, busy = false, confirmLabel, onConfirm, onClose }) {
  const { t } = usePreferences();
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (open) setAgreed(false);
  }, [open]);

  if (!open) return null;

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
