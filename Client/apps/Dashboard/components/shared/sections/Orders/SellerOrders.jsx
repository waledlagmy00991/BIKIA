import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog, Toast } from './components/Feedback';
import OrderTabs from './components/OrderTabs';
import OrdersToolbar from './components/OrdersToolbar';
import OrderCard from './components/OrderCard';
import OrderDetailsModal from './components/OrderDetailsModal';
import EmptyState from './components/EmptyState';
import { DAY, IN_TAB, TABS } from './constants';
import { STRINGS } from './strings';
import { useStrings } from './useStrings';

const NO_ORDERS = []; // stable default: a fresh [] each render re-triggered the sync effect endlessly

// Orders body (status tabs + toolbar + list/empty state).
// Props: orders (array, default []), lang ('en'|'ar'),
// callbacks: onAccept(order), onDecline(order), onCancel(order), onShipStatusChange(order, status).
export default function SellerOrders({ orders: ordersProp = NO_ORDERS, lang = 'en', onAccept, onDecline, onCancel, onShipStatusChange }) {
  const { s, money, date, dir } = useStrings(STRINGS, lang);
  const [orders, setOrders] = useState(ordersProp);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState('requests');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ requests: 'all', awaiting: 'awaiting', orders: 'all' });
  const [kind, setKind] = useState('all');
  const [toast, setToast] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => { setOrders(ordersProp); }, [ordersProp]);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const patch = useCallback((id, changes) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...changes } : o))), []);
  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  // Automatic expiry of unpaid orders once the deadline passes.
  useEffect(() => {
    if (!now) return;
    const lapsed = orders.filter((o) => o.status === 'awaiting' && o.deadline <= now);
    if (!lapsed.length) return;
    setOrders((list) => list.map((o) => (lapsed.some((l) => l.id === o.id) ? { ...o, status: 'expired', payment: 'expired' } : o)));
    say(s('expiredToast', { id: lapsed[0].id }), 'error');
  }, [now, orders, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const accept = (o) => {
    patch(o.id, { status: 'awaiting', deadline: Date.now() + DAY, payment: 'pending' });
    onAccept?.(o);
    say(s('acceptedToast', { id: o.id }));
  };
  const setShip = (o, shipping) => {
    if (shipping === 'cancelled') return setConfirm({ type: 'cancelShip', o });
    patch(o.id, { shipping });
    onShipStatusChange?.(o, shipping);
    say(s('shipToast', { id: o.id, status: s(`ship_${shipping}`) }));
  };
  const runConfirm = () => {
    const { type, o } = confirm;
    if (type === 'decline') {
      patch(o.id, { status: 'rejected' });
      onDecline?.(o);
      say(s('declinedToast', { id: o.id }));
    } else if (type === 'cancelShip') {
      patch(o.id, { shipping: 'cancelled', payment: 'refunded' });
      onShipStatusChange?.(o, 'cancelled');
      say(s('cancelToast', { id: o.id }));
    } else {
      patch(o.id, { status: 'cancelled', payment: 'cancelled' });
      onCancel?.(o);
      say(s('cancelAwToast', { id: o.id }));
    }
    setConfirm(null);
  };

  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t, orders.filter((o) => IN_TAB[t](o) && (t !== 'requests' || o.status === 'new') && (t !== 'awaiting' || o.status === 'awaiting')).length])),
    [orders],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const f = filters[tab];
    return orders
      .filter((o) => IN_TAB[tab](o))
      .filter((o) => (tab === 'orders' ? f === 'all' || o.shipping === f : f === 'all' || o.status === f))
      .filter((o) => tab !== 'awaiting' || kind === 'all' || o.kind === kind)
      .filter((o) => !q || [o.id, o.title, o.buyer.name].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => (tab === 'awaiting' && a.status === 'awaiting' && b.status === 'awaiting' ? a.deadline - b.deadline : b.createdAt - a.createdAt));
  }, [orders, tab, query, filters, kind]);

  const detail = orders.find((o) => o.id === detailId);
  const noData = orders.length === 0;

  return (
    <div className="so-root" dir={dir}>
      <OrderTabs tab={tab} onChange={setTab} counts={counts} s={s} />
      <OrdersToolbar
        tab={tab} query={query} onQuery={setQuery}
        status={filters[tab]} onStatus={(v) => setFilters((f) => ({ ...f, [tab]: v }))}
        kind={kind} onKind={setKind} total={visible.length} s={s}
      />

      {visible.length === 0 ? (
        <EmptyState title={noData ? s(`emptyTitle_${tab}`) : s(`empty_${tab}`)} description={noData ? s(`emptyDesc_${tab}`) : s('emptyHint')} />
      ) : (
        <ul className="so-list">
          {visible.map((o) => (
            <OrderCard
              key={o.id} order={o} tab={tab} now={now} s={s} money={money} date={date}
              onAccept={accept} onDecline={(x) => setConfirm({ type: 'decline', o: x })}
              onCancelAwaiting={(x) => setConfirm({ type: 'cancelAw', o: x })}
              onShip={setShip} onDetails={setDetailId}
            />
          ))}
        </ul>
      )}

      {detail && <OrderDetailsModal order={detail} s={s} money={money} date={date} onClose={() => setDetailId(null)} />}
      {confirm && (
        <ConfirmDialog
          danger
          title={s(confirm.type === 'decline' ? 'declineTitle' : confirm.type === 'cancelShip' ? 'cancelTitle' : 'cancelAwTitle')}
          text={s(confirm.type === 'decline' ? 'declineText' : confirm.type === 'cancelShip' ? 'cancelText' : 'cancelAwText')}
          confirmLabel={s('confirm')}
          cancelLabel={s('keep')}
          onConfirm={runConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
