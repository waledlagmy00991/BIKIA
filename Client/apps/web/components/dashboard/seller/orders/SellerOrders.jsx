'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog, Modal, Toast } from '../Feedback';
import { useSellerT } from '../useSellerT';
import { ORDERS_STRINGS } from './orders-strings';
import { SHIP_ALL, SHIP_STEPS, buildMockOrders } from './mock-orders';
import styles from './SellerOrders.module.css';

const DAY = 24 * 3600 * 1000;
const TABS = ['requests', 'awaiting', 'orders'];
const inTab = {
  requests: (o) => o.status === 'new' || o.status === 'rejected',
  awaiting: (o) => ['awaiting', 'expired', 'cancelled'].includes(o.status),
  orders: (o) => o.status === 'paid',
};
const STATUS_OPTIONS = {
  requests: ['new', 'rejected'],
  awaiting: ['awaiting', 'expired', 'cancelled'],
  orders: SHIP_ALL,
};
const TONES = {
  new: 'warn', awaiting: 'warn', pending: 'warn', rejected: 'bad', expired: 'bad', cancelled: 'bad', refunded: 'bad',
  paid: 'ok', preparing: 'warn', shipped: 'info', transit: 'info', delivered: 'ok', completed: 'ok',
};

function Badge({ tone, children }) {
  return (
    <span className={`${styles.badge} ${styles[`tone_${tone}`] ?? ''}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}

function clock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}

function Thumb({ order }) {
  const initials = order.title.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className={styles.thumb} style={{ '--h': order.tone }} aria-hidden="true">
      <span>{initials}</span>
      <em>{order.kind === 'auction' ? '⚖' : '▣'}</em>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className={styles.field}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default function SellerOrders() {
  const { s, money, date } = useSellerT(ORDERS_STRINGS);
  const [orders, setOrders] = useState(null);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState('requests');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ requests: 'all', awaiting: 'awaiting', orders: 'all' });
  const [kind, setKind] = useState('all');
  const [toast, setToast] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [confirm, setConfirm] = useState(null);

  // Mock data + clock are created on the client to avoid hydration differences.
  useEffect(() => {
    setOrders(buildMockOrders());
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const patch = useCallback((id, changes) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...changes } : o))), []);
  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  // Automatic expiry of unpaid orders once the 24h deadline passes.
  useEffect(() => {
    if (!orders || !now) return;
    const lapsed = orders.filter((o) => o.status === 'awaiting' && o.deadline <= now);
    if (!lapsed.length) return;
    setOrders((list) => list.map((o) => (lapsed.some((l) => l.id === o.id) ? { ...o, status: 'expired', payment: 'expired' } : o)));
    say(s('expiredToast', { id: lapsed[0].id }), 'error');
  }, [now, orders, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const accept = (o) => {
    patch(o.id, { status: 'awaiting', deadline: Date.now() + DAY, payment: 'pending' });
    say(s('acceptedToast', { id: o.id }));
  };
  const pay = (o) => {
    patch(o.id, { status: 'paid', payment: 'paid', shipping: 'preparing', paidAt: Date.now(), deposit: o.deposit === 'held' ? 'released' : o.deposit });
    say(s('paidToast', { id: o.id }));
  };
  const setShip = (o, shipping) => {
    if (shipping === 'cancelled') return setConfirm({ type: 'cancelShip', o });
    patch(o.id, { shipping });
    say(s('shipToast', { id: o.id, status: s(`ship_${shipping}`) }));
  };
  const runConfirm = () => {
    const { type, o } = confirm;
    if (type === 'decline') {
      patch(o.id, { status: 'rejected' });
      say(s('declinedToast', { id: o.id }));
    } else if (type === 'cancelShip') {
      patch(o.id, { shipping: 'cancelled', payment: 'refunded' });
      say(s('cancelToast', { id: o.id }));
    } else {
      patch(o.id, { status: 'cancelled', payment: 'cancelled' });
      say(s('cancelAwToast', { id: o.id }));
    }
    setConfirm(null);
  };

  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t, (orders ?? []).filter((o) => inTab[t](o) && (t !== 'requests' || o.status === 'new') && (t !== 'awaiting' || o.status === 'awaiting')).length])),
    [orders],
  );

  const visible = useMemo(() => {
    if (!orders) return [];
    const q = query.trim().toLowerCase();
    const f = filters[tab];
    return orders
      .filter((o) => inTab[tab](o))
      .filter((o) => (tab === 'orders' ? f === 'all' || o.shipping === f : f === 'all' || o.status === f))
      .filter((o) => tab !== 'awaiting' || kind === 'all' || o.kind === kind)
      .filter((o) => !q || [o.id, o.title, o.buyer.name].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => (tab === 'awaiting' && a.status === 'awaiting' && b.status === 'awaiting' ? a.deadline - b.deadline : b.createdAt - a.createdAt));
  }, [orders, tab, query, filters, kind]);

  const detail = orders?.find((o) => o.id === detailId);

  if (!orders) return <div className={styles.root} aria-busy="true" />;

  return (
    <div className={styles.root}>
      <p className={styles.demo}><i aria-hidden="true" />{s('demo')}</p>

      <div className={styles.tabs} role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`${styles.tab} ${tab === t ? styles.tabOn : ''}`} onClick={() => setTab(t)}>
            {s(`tab_${t}`)}
            <span className={styles.count}>{counts[t]}</span>
          </button>
        ))}
      </div>

      <div className={styles.toolbar}>
        <input type="search" className={styles.input} placeholder={s('search')} aria-label={s('search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className={styles.select}>
          <span>{s('filter_status')}</span>
          <select value={filters[tab]} onChange={(e) => setFilters((f) => ({ ...f, [tab]: e.target.value }))}>
            <option value="all">{s('all')}</option>
            {STATUS_OPTIONS[tab].map((v) => (
              <option key={v} value={v}>{s(tab === 'requests' ? `reqStatus_${v}` : tab === 'awaiting' ? `awStatus_${v}` : `ship_${v}`)}</option>
            ))}
          </select>
        </label>
        {tab === 'awaiting' && (
          <label className={styles.select}>
            <span>{s('filter_type')}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="all">{s('all')}</option>
              <option value="listing">{s('type_listing')}</option>
              <option value="auction">{s('type_auction')}</option>
            </select>
          </label>
        )}
        <span className={styles.results}>{s('results', { n: visible.length })}</span>
      </div>

      {visible.length === 0 ? (
        <div className={styles.empty}>
          <strong>{s(`empty_${tab}`)}</strong>
          <span>{s('emptyHint')}</span>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((o) => (
            <li key={o.id} className={styles.card}>
              <Thumb order={o} />
              <div className={styles.main}>
                <div className={styles.titleRow}>
                  <span className={styles.id}>{o.id}</span>
                  <span className={styles.kind}>{s(`type_${o.kind}`)}</span>
                  {tab === 'requests' && <Badge tone={TONES[o.status]}>{s(`reqStatus_${o.status}`)}</Badge>}
                  {tab === 'awaiting' && <Badge tone={TONES[o.status]}>{s(`awStatus_${o.status}`)}</Badge>}
                  {tab === 'orders' && <Badge tone={TONES[o.shipping]}>{s(`ship_${o.shipping}`)}</Badge>}
                  {tab !== 'requests' && <Badge tone={TONES[o.payment]}>{s(`pay_${o.payment}`)}</Badge>}
                </div>
                <h3 className={styles.name}>{o.title}</h3>
                <dl className={styles.fields}>
                  <Field label={o.kind === 'auction' ? s('winner') : s('buyer')}>{o.buyer.name}</Field>
                  {o.kind === 'auction' ? (
                    <>
                      <Field label={s('winningBid')}>{money(o.bid)}</Field>
                      <Field label={s('deposit')}>{s(`dep_${o.deposit}`)}</Field>
                    </>
                  ) : (
                    <>
                      <Field label={s('qty')}>{o.qty}</Field>
                      <Field label={tab === 'requests' ? s('offered') : tab === 'awaiting' ? s('agreed') : s('unitPrice')}>{money(o.unit)}</Field>
                    </>
                  )}
                  <Field label={tab === 'orders' ? s('finalPrice') : s('total')}><strong>{money(o.total)}</strong></Field>
                  <Field label={tab === 'requests' ? s('reqDate') : s('orderDate')}>{date(o.createdAt)}</Field>
                  {tab === 'orders' && <Field label={s('delivery')}>{o.buyer.city}</Field>}
                </dl>
                {o.kind === 'auction' && tab === 'awaiting' && o.status === 'awaiting' && <p className={styles.note}>{s('autoWinner')}</p>}
              </div>

              <div className={styles.side}>
                {tab === 'awaiting' && (
                  <div className={`${styles.timer} ${o.status !== 'awaiting' ? styles.timerOff : ''} ${o.status === 'awaiting' && o.deadline - now < 2 * 3600 * 1000 ? styles.timerUrgent : ''}`}>
                    {o.status === 'awaiting' ? (
                      <>
                        <span>{s('timeLeft')}</span>
                        <b dir="ltr">{clock(o.deadline - now)}</b>
                      </>
                    ) : (
                      <span>{s('expiredAt')} {date(o.deadline, true)}</span>
                    )}
                    <small>{s('deadline')}: {date(o.deadline, true)}</small>
                  </div>
                )}

                {tab === 'orders' && (
                  <label className={styles.select}>
                    <span>{s('shippingStatus')}</span>
                    <select value={o.shipping} onChange={(e) => setShip(o, e.target.value)} disabled={o.shipping === 'cancelled'}>
                      {SHIP_ALL.map((v) => <option key={v} value={v}>{s(`ship_${v}`)}</option>)}
                    </select>
                  </label>
                )}

                <div className={styles.actions}>
                  {tab === 'requests' && o.status === 'new' && (
                    <>
                      <button type="button" className={styles.primary} onClick={() => accept(o)}>{s('accept')}</button>
                      <button type="button" className={styles.danger} onClick={() => setConfirm({ type: 'decline', o })}>{s('decline')}</button>
                    </>
                  )}
                  {tab === 'awaiting' && o.status === 'awaiting' && (
                    <>
                      {o.kind === 'listing' && <button type="button" className={styles.danger} onClick={() => setConfirm({ type: 'cancelAw', o })}>{s('cancelAwaiting')}</button>}
                      <div className={styles.demoBtns} title={s('simNote')}>
                        <button type="button" className={styles.ghost} onClick={() => pay(o)}>{s('simPay')}</button>
                        <button type="button" className={styles.ghost} onClick={() => { patch(o.id, { deadline: Date.now() - 1000 }); }}>{s('simExpire')}</button>
                      </div>
                    </>
                  )}
                  {tab === 'orders' && SHIP_STEPS.indexOf(o.shipping) > -1 && o.shipping !== 'completed' && (
                    <button type="button" className={styles.primary} onClick={() => setShip(o, SHIP_STEPS[SHIP_STEPS.indexOf(o.shipping) + 1])}>{s('next')}</button>
                  )}
                  <button type="button" className={styles.ghost} onClick={() => setDetailId(o.id)}>{s('details')}</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {detail && (
        <Modal title={`${detail.id} · ${detail.title}`} wide onClose={() => setDetailId(null)} closeLabel={s('close')}>
          <dl className={styles.detailGrid}>
            <Field label={s('filter_type')}>{s(`type_${detail.kind}`)}</Field>
            <Field label={detail.kind === 'auction' ? s('winner') : s('buyer')}>{detail.buyer.name}<small>{detail.buyer.email}</small></Field>
            <Field label={s('qty')}>{detail.qty}</Field>
            <Field label={detail.kind === 'auction' ? s('winningBid') : s('unitPrice')}>{money(detail.kind === 'auction' ? detail.bid : detail.unit)}</Field>
            <Field label={s('total')}><strong>{money(detail.total)}</strong></Field>
            <Field label={s('paymentStatus')}><Badge tone={TONES[detail.payment]}>{s(`pay_${detail.payment}`)}</Badge></Field>
            {detail.kind === 'auction' && <Field label={s('deposit')}>{s(`dep_${detail.deposit}`)}</Field>}
            <Field label={s('reqDate')}>{date(detail.createdAt, true)}</Field>
            {detail.deadline && <Field label={s('deadline')}>{date(detail.deadline, true)}</Field>}
            <Field label={s('delivery')}>{detail.buyer.address}, {detail.buyer.city}<small>{s('phone')}: <span dir="ltr">{detail.buyer.phone}</span></small></Field>
          </dl>
          {detail.status === 'paid' && (
            <>
              <h3 className={styles.sub}>{s('timeline')}</h3>
              <ol className={styles.steps}>
                {SHIP_STEPS.map((st, i) => (
                  <li key={st} className={detail.shipping !== 'cancelled' && i <= SHIP_STEPS.indexOf(detail.shipping) ? styles.stepOn : ''}>{s(`ship_${st}`)}</li>
                ))}
              </ol>
              {detail.shipping === 'cancelled' && <Badge tone="bad">{s('ship_cancelled')}</Badge>}
            </>
          )}
        </Modal>
      )}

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
