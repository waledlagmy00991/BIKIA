'use client';

import { useCallback, useEffect, useState } from 'react';
import RequireAuth from '@/components/auth/RequireAuth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { listPurchaseRequests } from '@/api/purchaseRequests';
import RequestList from './RequestList';
import { ListSkeleton } from '@/components/shared/Skeletons';

function RequestsBody({ view }) {
  const { t } = usePreferences();
  const [state, setState] = useState({ status: 'loading', requests: [] });

  const load = useCallback(() => {
    listPurchaseRequests(view === 'seller' ? 'seller' : undefined)
      .then((payload) => setState({ status: 'done', requests: payload?.data ?? [] }))
      .catch(() => setState({ status: 'error', requests: [] }));
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [load]);

  if (state.status === 'loading') return <ListSkeleton rows={5} />;
  if (state.status === 'error') return <p>{t('orders.loadError')}</p>;
  return <RequestList requests={state.requests} view={view} onChanged={load} />;
}

export default function RequestsClient({ view, next }) {
  return (
    <RequireAuth next={next}>
      <RequestsBody view={view} />
    </RequireAuth>
  );
}
