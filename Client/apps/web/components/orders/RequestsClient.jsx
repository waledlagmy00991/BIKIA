'use client';

import { useCallback, useEffect, useState } from 'react';
import RequireAuth from '@/components/auth/RequireAuth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { listPurchaseRequests } from '@/api/purchaseRequests';
import RequestList from './RequestList';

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

  if (state.status === 'loading') return <p className="dash-sub">{t('auth.loading')}</p>;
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
