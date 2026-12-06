'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import RequireAuth from '@/components/auth/RequireAuth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getPurchaseRequest } from '@/api/purchaseRequests';
import PayPanel from './PayPanel';
import PayCardSkeleton from './PayCardSkeleton';
import styles from './orders.module.css';

function PayBody({ id }) {
  const { t } = usePreferences();
  const [state, setState] = useState({ status: 'loading', request: null });

  const load = useCallback(() => {
    getPurchaseRequest(id)
      .then((payload) => setState({ status: 'done', request: payload?.data ?? null }))
      .catch(() => setState({ status: 'error', request: null }));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (state.status === 'loading') return <PayCardSkeleton />;
  if (state.status === 'error' || !state.request) return <p>{t('orders.loadError')}</p>;

  return (
    <>
      <Link href="/dashboard/purchases" className={styles.backLink}>
        ← {t('orders.backToPurchases')}
      </Link>
      <h1>{t('orders.payTitle')}</h1>
      <p className="dash-sub">{t('orders.paySub')}</p>
      <PayPanel request={state.request} onChanged={load} />
    </>
  );
}

export default function PayPageClient() {
  const params = useParams();
  const id = params?.id;
  return (
    <RequireAuth next={id ? `/purchases/${id}/pay` : '/dashboard'}>
      <main className="dash">
        {id ? <PayBody id={id} /> : <p>Not found.</p>}
      </main>
    </RequireAuth>
  );
}
