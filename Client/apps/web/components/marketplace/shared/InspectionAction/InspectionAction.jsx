'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { inspectionFee } from '@bikia/catalog/inspections';
import FlairButton from '@bikia/ui/FlairButton';
import { useLoginGate } from '@/components/auth/LoginGate';
import { useVerificationGate } from '@/components/auth/VerificationGate';
import { useCompanyVerified } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { previewRequestToInspection } from '@/api/previews';
import styles from './InspectionAction.module.css';

function inspectionLabel(t, inspection) {
  if (inspection?.status === 'completed') return t('listings.inspect.completedAction');
  if (inspection?.status === 'in-progress') return t('listings.inspect.progressAction');
  return t('listings.preview');
}

export default function InspectionAction({ title, inspection, onRequest, targetType = 'listing' }) {
  const { t } = usePreferences();
  const gate = useLoginGate();
  const vgate = useVerificationGate();
  const verification = useCompanyVerified();
  const [currentInspection, setCurrentInspection] = useState(inspection);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fee = inspectionFee();
  const hasInspection = Boolean(currentInspection);
  const statusKey = currentInspection?.status === 'completed' ? 'listings.inspect.completed' : 'listings.inspect.progress';
  const independentKey = targetType === 'auction' ? 'auc.inspect.independent' : 'listings.inspect.independent';
  const errorKey = error === 'notFound' && targetType === 'auction' ? 'auc.inspect.err.notFound' : `listings.inspect.err.${error}`;

  useEffect(() => {
    setCurrentInspection(inspection);
  }, [inspection]);

  const close = useCallback(() => {
    if (busy) return;
    setOpen(false);
    setError('');
  }, [busy]);

  const openInspection = () => {
    if (!gate || !gate.requireLogin('inspect')) return;
    if (verification.status === 'done' && !verification.verified) {
      vgate?.requireVerification();
      return;
    }
    setError('');
    setOpen(true);
  };

  const confirmInspection = async () => {
    if (busy || hasInspection) return;
    setBusy(true);
    setError('');
    try {
      const result = await onRequest();
      if (!result?.ok) {
        if (result?.code === 'auth') {
          setOpen(false);
          gate?.requireLogin?.('inspect');
          return;
        }
        setError(result?.code ?? 'unavailableService');
        return;
      }
      setCurrentInspection(previewRequestToInspection(result.inspection) ?? result.inspection);
    } catch {
      setError('unavailableService');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.overflow = overflow;
    };
  }, [busy, close, open]);

  return (
    <div className={styles.root}>
      <FlairButton type="button" className={`${styles.button} ${hasInspection ? styles.active : ''}`} onClick={openInspection}>
        {inspectionLabel(t, currentInspection)}
      </FlairButton>
      {open && createPortal(
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="inspection-title" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
          <div className={styles.panel}>
            <h2 id="inspection-title">{t('listings.inspect.title')}</h2>
            <p className={styles.item}>{title}</p>
            {hasInspection ? (
              <p className={styles.status} role="status">
                {t(statusKey)}
              </p>
            ) : (
              <>
                <p className={styles.total}>
                  {t('listings.inspect.fee')}: <b>{fee.toLocaleString('en-US')} {t('auc.unit.egp')}</b>
                </p>
                <p className={styles.status}>{t(independentKey)}</p>
              </>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {t(errorKey)}
              </p>
            )}
            <div className={styles.actions}>
              {!hasInspection && (
                <FlairButton type="button" className={styles.button} disabled={busy} onClick={confirmInspection}>
                  {busy ? t('listings.inspect.sending') : t('listings.inspect.send')}
                </FlairButton>
              )}
              <FlairButton type="button" className={styles.button} disabled={busy} onClick={close}>
                {t('listings.close')}
              </FlairButton>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
