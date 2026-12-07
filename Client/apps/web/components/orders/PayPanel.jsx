'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import FlairButton from '@bikia/ui/FlairButton';
import { countdownText, formatDateTime, money } from './format';
import OrderPaymentGate from './OrderPaymentGate';
import styles from './orders.module.css';

const MESSAGES = {
  pending: 'orders.waitingSeller',
  rejected: 'orders.rejectedNote',
  expired: 'orders.expiredNote',
  paid: 'orders.paidDone',
  cancelled: 'orders.expiredNote',
};

export default function PayPanel({ request, onChanged }) {
  const { t, lang } = usePreferences();
  const router = useRouter();
  const reload = useMemo(() => onChanged ?? (() => router.refresh()), [onChanged, router]);
  const [payOpen, setPayOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const lastRefresh = useRef(0);
  const accepted = request.status === 'accepted' && Boolean(request.deadline);

  useEffect(() => {
    if (!accepted) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [accepted]);

  useEffect(() => {
    if (!accepted) return;
    if (request.deadline > now || Date.now() - lastRefresh.current < 3000) return;
    lastRefresh.current = Date.now();
    reload();
  }, [accepted, now, request.deadline, reload]);

  return (
    <article className={styles.payCard}>
      <h2>{request.listingTitle}</h2>
      <dl className={styles.facts}>
        <div>
          <dt>{t('orders.qty')}</dt>
          <dd>{`${request.quantity} ${request.unit ?? ''}`.trim()}</dd>
        </div>
        <div>
          <dt>{t('orders.unitPrice')}</dt>
          <dd>{money(request.unitPrice)}</dd>
        </div>
        {request.total != null && (
          <div>
            <dt>{t('orders.total')}</dt>
            <dd>{money(request.total)}</dd>
          </div>
        )}
        {Number(request.shippingAmount) > 0 && (
          <div>
            <dt>{t('orders.shipping')}</dt>
            <dd>{money(request.shippingAmount)}</dd>
          </div>
        )}
        {request.deadline && (
          <div>
            <dt>{t('orders.deadline')}</dt>
            <dd>{formatDateTime(lang, request.deadline)}</dd>
          </div>
        )}
      </dl>
      {request.noteToSeller && (
        <p className={styles.note}>
          <b>{t('orders.note')}:</b> {request.noteToSeller}
        </p>
      )}
      {accepted && (
        <p className={styles.countdown}>
          {t('orders.expiresIn')}: <b>{countdownText(request.deadline - now)}</b>
        </p>
      )}
      {accepted && (
        <div className={styles.actions}>
          <FlairButton
            type="button"
            className={styles.actionBtn}
            onClick={() => setPayOpen(true)}
          >
            {t('orders.pay')}
          </FlairButton>
        </div>
      )}
      {!accepted && MESSAGES[request.status] && <p className={styles.info}>{t(MESSAGES[request.status])}</p>}
      <OrderPaymentGate
        open={payOpen}
        kind="purchase"
        id={request.id}
        title={request.listingTitle}
        partyName={request.sellerName ?? ''}
        fallbackAmount={request.total}
        platformShips={String(request.shippingResponsibility ?? '').toUpperCase() === 'PLATFORM'}
        onClose={() => setPayOpen(false)}
        onPaid={reload}
      />
    </article>
  );
}
