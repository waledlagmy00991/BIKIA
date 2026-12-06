'use client';

import { useEffect, useState } from 'react';
import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';
import { RoleOrdersSkeleton, RoleWalletSkeleton } from '../RoleSkeletons';
import './BuyerDashboard.css';

const ORDER_SECTIONS = [
  {
    key: 'pending',
    titleKey: 'dash.orders.section.requests',
    badgeKey: 'dash.orders.badge.requests',
  },
  {
    key: 'payment',
    titleKey: 'dash.buyer.orders.payment',
    badgeKey: 'dash.orders.badge.awaitingPayment',
  },
  {
    key: 'history',
    titleKey: 'dash.buyer.orders.history',
    badgeKey: 'dash.orders.badge.inProgress',
  },
];

function numberValue(value) {
  if (value == null || value === '') {
    return null;
  }

  const number = Number(String(value).replaceAll(',', ''));
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value, language) {
  const number = numberValue(value);
  if (number === null) {
    return '—';
  }

  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(number);
}

function formatDate(value, language) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatCountdown(deadline, now) {
  if (!deadline) {
    return '--:--:--';
  }

  const deadlineTime = new Date(deadline).getTime();
  if (!Number.isFinite(deadlineTime)) {
    return '--:--:--';
  }

  const remaining = Math.max(0, deadlineTime - now);
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

function normalizeStatus(status) {
  return String(status ?? '').toLowerCase().replaceAll('_', '-');
}

function statusText(status, t) {
  const value = String(status ?? '').trim();
  if (!value) {
    return '—';
  }

  const key = `dash.status.${normalizeStatus(value)}`;
  const translated = t(key);
  return translated === key ? value : translated;
}

function statusTone(status) {
  const value = normalizeStatus(status);
  if (['paid', 'completed', 'delivered'].includes(value)) return 'ok';
  if (['rejected', 'expired', 'cancelled'].includes(value)) return 'bad';
  if (['pending', 'accepted'].includes(value)) return 'warn';
  return 'info';
}

function orderSection(status) {
  if (status === 'pending') return 'pending';
  if (status === 'accepted') return 'payment';
  return 'history';
}

function orderInitials(title) {
  const words = String(title ?? '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—';
}

function buildBuyerOrders(data) {
  const buyerData = data?.buyer ?? data;
  const requests = buyerData?.requests ?? buyerData?.purchaseRequests ?? buyerData?.orders ?? [];

  return requests.map((request) => {
    const listing = request.listing ?? {};
    const listingId = listing.id ?? request.listingId ?? '';
    const quantity = request.acceptedQuantity ?? request.requestedQuantity ?? request.quantity;
    const unitPrice = request.acceptedUnitPrice
      ?? request.agreedUnitPrice
      ?? request.unitPrice
      ?? request.listingPriceAtRequest;
    const total = request.total ?? (
      quantity != null && unitPrice != null ? Number(quantity) * Number(unitPrice) : null
    );

    return {
      id: request.id,
      title: listing.title ?? request.listingTitle ?? '',
      seller: request.sellerName ?? request.seller?.name ?? request.sellerCompany?.name ?? '',
      quantity: numberValue(quantity),
      unit: request.unit ?? listing.unit ?? '',
      unitPrice: numberValue(unitPrice),
      amount: numberValue(total),
      status: normalizeStatus(request.status),
      paymentStatus: request.paymentStatus ?? '',
      fulfillmentStatus: request.fulfillmentStatus ?? request.orderStatus ?? '',
      deadline: request.deadline ?? request.paymentDeadline ?? request.responseDeadline ?? null,
      createdAt: request.createdAt ?? null,
      href: request.href ?? (listingId ? `/listings/${encodeURIComponent(listingId)}` : ''),
      image: listing.imageUrl ?? listing.image ?? '',
    };
  });
}

function orderMatchesFilters(order, query, status) {
  if (status !== 'all' && order.status !== status && normalizeStatus(order.fulfillmentStatus) !== status) {
    return false;
  }

  const search = query.trim().toLowerCase();
  if (!search) {
    return true;
  }

  return [order.id, order.title, order.seller]
    .some((value) => String(value ?? '').toLowerCase().includes(search));
}

function BuyerOrderCard({
  order,
  t,
  language,
  currentTime,
  busy,
  expanded,
  handlePay,
  handleCancel,
  onToggleDetails,
  runAction,
}) {
  const title = order.href
    ? <a className="buyer-order-title" href={order.href}>{order.title || '—'}</a>
    : <h3 className="buyer-order-title">{order.title || '—'}</h3>;
  const isPending = order.status === 'pending';
  const isPayment = order.status === 'accepted';
  const deadlineTime = new Date(order.deadline).getTime();
  const urgent = Number.isFinite(deadlineTime) && deadlineTime - currentTime < 7200000;

  return (
    <article className="buyer-panel buyer-order-card">
      <div className="buyer-order-thumb" aria-hidden="true">
        {order.image ? <img src={order.image} alt="" /> : <span>{orderInitials(order.title)}</span>}
      </div>
      <div className="buyer-order-main">
        <div className="buyer-order-meta">
          <span className={`buyer-order-badge buyer-order-badge-${statusTone(order.status)}`}>{statusText(order.status, t)}</span>
          {order.paymentStatus && <span className="buyer-order-badge buyer-order-badge-info">{statusText(order.paymentStatus, t)}</span>}
        </div>
        {title}
        <dl className="buyer-order-details">
          <div><dt>{t('dash.buyer.orders.seller')}</dt><dd>{order.seller || '—'}</dd></div>
          <div><dt>{t('orders.qty')}</dt><dd>{formatNumber(order.quantity, language)} {order.unit}</dd></div>
          <div><dt>{t('orders.unitPrice')}</dt><dd>{formatNumber(order.unitPrice, language)}</dd></div>
          <div><dt>{t('orders.total')}</dt><dd>{formatNumber(order.amount, language)}</dd></div>
        </dl>
        {expanded && (
          <dl className="buyer-order-details buyer-order-extra">
            <div><dt>{t('dash.orders.requestDate')}</dt><dd>{formatDate(order.createdAt, language)}</dd></div>
            {order.deadline && <div><dt>{t('dash.orders.paymentDeadline')}</dt><dd>{formatDate(order.deadline, language)}</dd></div>}
            {order.fulfillmentStatus && <div><dt>{t('dash.orders.delivery')}</dt><dd>{statusText(order.fulfillmentStatus, t)}</dd></div>}
          </dl>
        )}
      </div>
      <div className="buyer-order-side">
        {isPayment && order.deadline && (
          <div className="buyer-order-timer" data-urgent={urgent || undefined}>
            <span>{t('dash.orders.timeRemaining')}</span>
            <b dir="ltr">{formatCountdown(order.deadline, currentTime)}</b>
            <small>{t('dash.orders.deadline')}: {formatDate(order.deadline, language)}</small>
          </div>
        )}
        <div className="buyer-order-actions">
          {isPending && <button type="button" className="buyer-order-danger" disabled={busy || !handleCancel} onClick={() => runAction(order, handleCancel)}>{busy ? t('bd.req.working') : t('orders.cancel')}</button>}
          {isPayment && <button type="button" className="buyer-order-primary" disabled={busy || !handlePay} onClick={() => runAction(order, handlePay)}>{busy ? t('bd.req.working') : t('orders.pay')}</button>}
          <button type="button" className="buyer-order-ghost" onClick={onToggleDetails}>{expanded ? t('dash.orders.hideDetails') : t('dash.common.viewDetails')}</button>
        </div>
      </div>
    </article>
  );
}

function BuyerWallet({ wallet, t, language }) {
  if (!wallet || Object.keys(wallet).length === 0) {
    return (
      <div className="buyer-wallet-empty">
        <EmptySection title={t('dash.nav.wallet')} message={t('dash.buyer.wallet.empty')} t={t} />
      </div>
    );
  }

  const currency = wallet.currency ?? t('auc.unit.egp');
  const transactions = wallet.transactions ?? [];

  return (
    <section className="buyer-wallet">
      <div className="buyer-wallet-metrics">
        <article className="buyer-panel buyer-wallet-card">
          <span>{t('dash.buyer.wallet.balance')}</span>
          <strong>{formatNumber(wallet.balance ?? wallet.availableBalance, language)} <small>{currency}</small></strong>
        </article>
        <article className="buyer-panel buyer-wallet-card">
          <span>{t('dash.buyer.wallet.pending')}</span>
          <strong>{formatNumber(wallet.pendingBalance ?? wallet.pending, language)} <small>{currency}</small></strong>
        </article>
      </div>
      <section className="buyer-wallet-transactions">
        <h2>{t('dash.buyer.wallet.transactions')}</h2>
        {transactions.length === 0 ? (
          <div className="buyer-panel buyer-wallet-no-transactions">{t('dash.buyer.wallet.empty')}</div>
        ) : (
          <ul className="buyer-wallet-list">
            {transactions.map((transaction) => (
              <li key={transaction.id} className="buyer-panel">
                <div>
                  <strong>{transaction.title ?? transaction.type ?? '—'}</strong>
                  <span>{formatDate(transaction.createdAt ?? transaction.date, language)}</span>
                </div>
                <b>{formatNumber(transaction.amount, language)} {currency}</b>
                <span className={`buyer-order-badge buyer-order-badge-${statusTone(transaction.status)}`}>{statusText(transaction.status, t)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

export default function BuyerDashboard({
  title,
  activeSection,
  t,
  language = 'en',
  data,
  loading = false,
  error = '',
  handlePay,
  handleCancel,
}) {
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [busyId, setBusyId] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState('');
  const buyerData = data?.buyer ?? data;
  const orders = buildBuyerOrders(data);
  const wallet = buyerData?.wallet ?? {};
  const statusOptions = [...new Set(orders.map((order) => normalizeStatus(order.fulfillmentStatus || order.status)).filter(Boolean))];
  const hasDeadline = activeSection === 'orders' && orders.some((order) => order.deadline);
  const visibleOrders = orders.filter((order) => orderMatchesFilters(order, query, statusFilter));
  const groupedOrders = { pending: [], payment: [], history: [] };

  visibleOrders.forEach((order) => {
    groupedOrders[orderSection(order.status)].push(order);
  });

  const toggleDetails = (orderId) => {
    setExpandedId((current) => current === orderId ? '' : orderId);
  };

  useEffect(() => {
    if (!hasDeadline) {
      return undefined;
    }

    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasDeadline]);

  const runAction = async (order, action) => {
    if (!action) {
      return;
    }

    setBusyId(order.id);
    try {
      await action(order.id);
    } finally {
      setBusyId('');
    }
  };

  if (!['orders', 'wallet'].includes(activeSection)) {
    return (
      <DashboardSection title={title}>
        <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
      </DashboardSection>
    );
  }

  let content;
  if (loading) {
    content = activeSection === 'wallet'
      ? <RoleWalletSkeleton />
      : <RoleOrdersSkeleton sections={2} cardsPerSection={2} />;
  } else if (error) {
    content = <div className="buyer-panel buyer-status buyer-error">{error}</div>;
  } else if (activeSection === 'wallet') {
    content = <BuyerWallet wallet={wallet} t={t} language={language} />;
  } else {
    const emptyMessage = orders.length === 0
      ? t('dash.buyer.orders.empty')
      : t('dash.buyer.orders.noMatches');

    content = (
      <div className="buyer-orders">
        <div className="buyer-order-toolbar">
          <input type="search" className="buyer-order-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('dash.buyer.orders.searchPlaceholder')} aria-label={t('dash.buyer.orders.searchLabel')} />
          <label className="buyer-order-filter">
            <span>{t('dash.table.status')}</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">{t('common.all')}</option>
              {statusOptions.map((status) => <option key={status} value={status}>{statusText(status, t)}</option>)}
            </select>
          </label>
          <span className="buyer-order-results">{visibleOrders.length} {t('dash.orders.results')}</span>
        </div>
        {ORDER_SECTIONS.map((section) => {
          const sectionOrders = groupedOrders[section.key];
          return (
            <section key={section.key} className="buyer-order-section">
              <div className="buyer-order-section-header">
                <h2>{t(section.titleKey)}</h2>
                <span className="buyer-order-count">{t(section.badgeKey)} ({sectionOrders.length})</span>
              </div>
              {sectionOrders.length === 0 ? (
                <div className="buyer-panel buyer-order-empty"><p>{emptyMessage}</p></div>
              ) : (
                <div className="buyer-orders-list">
                  {sectionOrders.map((order) => (
                    <BuyerOrderCard
                      key={order.id}
                      order={order}
                      t={t}
                      language={language}
                      currentTime={currentTime}
                      busy={busyId === order.id}
                      expanded={expandedId === order.id}
                      handlePay={handlePay}
                      handleCancel={handleCancel}
                      onToggleDetails={() => toggleDetails(order.id)}
                      runAction={runAction}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <DashboardSection title={title}>
      {content}
    </DashboardSection>
  );
}
