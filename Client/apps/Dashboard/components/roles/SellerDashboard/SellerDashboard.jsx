'use client';

import { useEffect, useState } from 'react';
import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage, sectionHasItemActions } from '../../../config/dashboardConfig';
import './SellerDashboard.css';

const ORDER_SECTIONS = [
  {
    key: 'requests',
    titleKey: 'dash.orders.section.requests',
    badgeKey: 'dash.orders.badge.requests',
  },
  {
    key: 'awaitingPayment',
    titleKey: 'dash.orders.section.awaitingPayment',
    badgeKey: 'dash.orders.badge.awaitingPayment',
  },
  {
    key: 'inProgress',
    titleKey: 'dash.orders.section.inProgress',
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

function shortId(id) {
  return String(id ?? '').split(':').pop().split('@')[0];
}

function orderInitials(title) {
  const words = String(title ?? '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—';
}

function statusTone(status) {
  const value = normalizeStatus(status);
  if (['paid', 'completed', 'delivered', 'second-offer-accepted'].includes(value)) return 'ok';
  if (['rejected', 'expired', 'cancelled', 'refunded'].includes(value)) return 'bad';
  if (['pending', 'accepted', 'awaiting-payment', 'second-offer', 'preparing'].includes(value)) return 'warn';
  return 'info';
}

function orderMatchesFilters(order, query, status, kind) {
  if (status !== 'all' && order.status !== status && normalizeStatus(order.fulfillmentStatus) !== status) return false;
  if (kind !== 'all' && order.kind !== kind) return false;

  const search = query.trim().toLowerCase();
  if (!search) return true;

  return [order.id, order.title, order.buyer, order.buyerEmail]
    .some((value) => String(value ?? '').toLowerCase().includes(search));
}

function listingOrder(request) {
  const listing = request.listing ?? {};
  const listingId = listing.id ?? request.listingId ?? '';
  const buyerId = request.buyerId ?? request.buyer?.id;
  const quantity = request.acceptedQuantity ?? request.requestedQuantity ?? request.quantity;
  const unitPrice = request.acceptedUnitPrice
    ?? request.agreedUnitPrice
    ?? request.unitPrice
    ?? request.listingPriceAtRequest;
  const total = request.total ?? Number(quantity) * Number(unitPrice);

  return {
    id: `listing-${request.id}`,
    requestId: request.id,
    kind: 'listing',
    title: listing.title ?? request.listingTitle ?? '',
    buyer: request.buyerName ?? request.buyer?.name ?? request.buyerCompany?.name ?? shortId(buyerId),
    buyerEmail: request.buyerEmail ?? request.buyer?.email ?? '',
    buyerPhone: request.buyerPhone ?? request.buyer?.phone ?? '',
    buyerAddress: request.shippingAddress ?? request.buyer?.address ?? '',
    buyerCity: request.shippingCity ?? request.buyer?.city ?? '',
    quantity: numberValue(quantity),
    unit: request.unit ?? listing.unit ?? '',
    unitPrice: numberValue(unitPrice),
    amount: numberValue(total),
    status: normalizeStatus(request.status),
    paymentStatus: request.paymentStatus ?? '',
    deadline: request.deadline ?? request.paymentDeadline ?? request.responseDeadline ?? null,
    fulfillmentStatus: request.fulfillmentStatus ?? request.orderStatus ?? '',
    createdAt: request.createdAt ?? null,
    href: listingId ? `/listings/${listingId}` : '',
    image: listing.imageUrl ?? listing.image ?? '',
  };
}

function auctionOrder(auction) {
  const settlement = auction.settlement ?? {};
  const buyerId = settlement.soldToId ?? settlement.winnerId ?? settlement.secondBidderId ?? auction.winnerId;
  const amount = settlement.soldAmount ?? settlement.winnerAmount ?? settlement.secondBidAmount ?? auction.currentBid;

  return {
    id: `auction-${auction.id}`,
    requestId: null,
    kind: 'auction',
    title: auction.title ?? auction.listing?.title ?? '',
    buyer: settlement.buyerName ?? auction.winnerName ?? shortId(buyerId),
    buyerEmail: settlement.buyerEmail ?? settlement.buyer?.email ?? auction.winnerEmail ?? '',
    buyerPhone: settlement.buyerPhone ?? settlement.buyer?.phone ?? auction.winnerPhone ?? '',
    buyerAddress: settlement.shippingAddress ?? settlement.buyer?.address ?? auction.shippingAddress ?? '',
    buyerCity: settlement.shippingCity ?? settlement.buyer?.city ?? auction.shippingCity ?? '',
    quantity: numberValue(auction.quantity ?? auction.listing?.quantity),
    unit: auction.unit ?? auction.listing?.unit ?? '',
    unitPrice: null,
    amount: numberValue(amount),
    status: normalizeStatus(settlement.status),
    paymentStatus: settlement.paymentStatus ?? auction.paymentStatus ?? '',
    deposit: settlement.deposit ?? auction.deposit ?? '',
    deadline: settlement.paymentDeadline ?? settlement.offerDeadline ?? auction.winnerPaymentDeadline ?? null,
    fulfillmentStatus: auction.fulfillmentStatus ?? settlement.fulfillmentStatus ?? '',
    createdAt: auction.createdAt ?? auction.endAt ?? null,
    href: auction.id ? `/auctions/${auction.id}` : '',
    image: auction.imageUrl ?? auction.image ?? auction.listing?.imageUrl ?? auction.listing?.image ?? '',
  };
}

function newestFirst(first, second) {
  return String(second.createdAt ?? '').localeCompare(String(first.createdAt ?? ''));
}

function buildSellerOrders(data) {
  const sellerData = data?.seller ?? data;
  const requests = sellerData?.requests ?? [];
  const auctions = sellerData?.auctions ?? [];
  const orders = requests.map(listingOrder).concat(auctions.map(auctionOrder));
  const result = {
    requests: [],
    awaitingPayment: [],
    inProgress: [],
  };

  orders.forEach((order) => {
    if (order.kind === 'listing') {
      if (order.status === 'pending') {
        result.requests.push(order);
      }
      if (order.status === 'accepted') {
        result.awaitingPayment.push(order);
      }
      if (order.status === 'paid') {
        result.inProgress.push(order);
      }
    } else {
      if (order.status === 'awaiting-payment' || order.status === 'second-offer') {
        result.awaitingPayment.push(order);
      }
      if (order.status === 'paid' || order.status === 'second-offer-accepted') {
        result.inProgress.push(order);
      }
    }
  });

  result.requests.sort(newestFirst);
  result.awaitingPayment.sort(newestFirst);
  result.inProgress.sort(newestFirst);
  return result;
}

function SellerItemsEmpty({ message }) {
  return (
    <div className="seller-items-empty">
      <span className="seller-items-empty-icon" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12.2V4a1 1 0 0 1 1-1h8.2a1 1 0 0 1 .7.3l8 8a1 1 0 0 1 0 1.4l-7.2 7.2a1 1 0 0 1-1.4 0l-8-8a1 1 0 0 1-.3-.7Z" />
          <circle cx="8" cy="8" r="1.4" />
        </svg>
      </span>
      <strong>{message}</strong>
    </div>
  );
}

function SellerItemCard({ item, section, t, language }) {
  const isListing = section === 'listings';
  const path = isListing ? 'listings' : 'auctions';
  const id = String(item.id ?? '');
  const href = id ? `/${path}/${encodeURIComponent(id)}` : '';
  const titleText = item.title || '—';
  const title = href
    ? <a className="seller-order-title" href={href}>{titleText}</a>
    : <h3 className="seller-order-title">{titleText}</h3>;
  const typeLabel = isListing ? t('dash.nav.listings') : t('dash.nav.auctions');

  let details;
  if (isListing) {
    details = (
      <>
        <div><dt>{t('bd.req.quantity')}</dt><dd>{formatNumber(item.quantity, language)} {item.unit}</dd></div>
        <div><dt>{t('bd.req.price')}</dt><dd>{formatNumber(item.price, language)}</dd></div>
        <div><dt>{t('dash.table.category')}</dt><dd>{item.category || '—'}</dd></div>
        <div><dt>{t('listings.filter.location')}</dt><dd>{item.location || '—'}</dd></div>
      </>
    );
  } else {
    details = (
      <>
        <div><dt>{t('auc.currentBid')}</dt><dd>{formatNumber(item.currentBid, language)}</dd></div>
        <div><dt>{t('dash.table.bids')}</dt><dd>{formatNumber(item.bidCount, language)}</dd></div>
        <div><dt>{t('dash.table.endsAt')}</dt><dd>{formatDate(item.endsAt, language)}</dd></div>
      </>
    );
  }

  return (
    <article className="seller-panel seller-item-card">
      <div className="seller-order-header">
        <div>{title}<span className="seller-order-type">{typeLabel}</span></div>
        <span className="seller-order-status">{statusText(item.status, t)}</span>
      </div>
      <dl className="seller-order-details">{details}</dl>
    </article>
  );
}

function SellerOrderBadge({ status, t }) {
  const tone = statusTone(status);
  return <span className={`seller-order-badge seller-order-badge-${tone}`}><i aria-hidden="true" />{statusText(status, t)}</span>;
}

function SellerOrderCard({
  order,
  sectionKey,
  t,
  language,
  busy,
  expanded,
  currentTime,
  handleApprove,
  handleDecline,
  runAction,
  onToggleDetails,
}) {
  const isRequest = sectionKey === 'requests';
  const isAwaitingPayment = sectionKey === 'awaitingPayment';
  const typeLabel = order.kind === 'auction' ? t('dash.nav.auctions') : t('dash.nav.listings');
  const title = order.href
    ? <a className="seller-order-title" href={order.href}>{order.title || '—'}</a>
    : <h3 className="seller-order-title">{order.title || '—'}</h3>;
  let displayStatus = order.fulfillmentStatus || order.status;
  let amount = order.amount;

  if (isRequest) {
    displayStatus = 'pending';
    amount = order.unitPrice;
  }
  if (isAwaitingPayment) {
    displayStatus = 'accepted';
  }

  const deadlineTime = new Date(order.deadline).getTime();
  const urgent = Number.isFinite(deadlineTime) && deadlineTime - currentTime < 7200000;

  return (
    <article className="seller-panel seller-order-card">
      <div className="seller-order-thumb" aria-hidden="true">
        {order.image ? <img src={order.image} alt="" /> : <span>{orderInitials(order.title)}</span>}
      </div>
      <div className="seller-order-main">
        <div className="seller-order-title-row">
          <span className="seller-order-id">{order.requestId ?? order.id}</span>
          <span className="seller-order-kind">{typeLabel}</span>
          <SellerOrderBadge status={displayStatus} t={t} />
          {order.paymentStatus && <SellerOrderBadge status={order.paymentStatus} t={t} />}
        </div>
        {title}
        <dl className="seller-order-details">
          <div><dt>{order.kind === 'auction' ? t('dash.orders.winningBuyer') : t('bd.req.buyer')}</dt><dd>{order.buyer || '—'}</dd></div>
          {order.quantity !== null && <div><dt>{t('bd.req.quantity')}</dt><dd>{formatNumber(order.quantity, language)} {order.unit}</dd></div>}
          <div><dt>{isRequest ? t('bd.req.price') : t('orders.total')}</dt><dd>{formatNumber(amount, language)}</dd></div>
          {order.kind === 'auction' && order.deposit && <div><dt>{t('dash.orders.securityDeposit')}</dt><dd>{statusText(order.deposit, t)}</dd></div>}
        </dl>
      </div>
      <div className="seller-order-side">
        {isAwaitingPayment && order.deadline && (
          <div className="seller-order-timer" data-urgent={urgent || undefined}>
            <span>{t('dash.orders.timeRemaining')}</span>
            <b dir="ltr">{formatCountdown(order.deadline, currentTime)}</b>
            <small>{t('dash.orders.deadline')}: {formatDate(order.deadline, language)}</small>
          </div>
        )}
        <div className="seller-order-actions">
          {isRequest && order.kind === 'listing' && (
            <>
              <button type="button" className="seller-order-primary" disabled={busy || !handleApprove} onClick={() => runAction(order, handleApprove)}>{busy ? t('bd.req.working') : t('bd.req.approve')}</button>
              <button type="button" className="seller-order-danger" disabled={busy || !handleDecline} onClick={() => runAction(order, handleDecline)}>{busy ? t('bd.req.working') : t('bd.req.reject')}</button>
            </>
          )}
          <button type="button" className="seller-order-ghost" onClick={onToggleDetails}>{expanded ? t('dash.orders.hideDetails') : t('dash.common.viewDetails')}</button>
        </div>
      </div>
      {expanded && (
        <div className="seller-order-extra">
          <dl className="seller-order-details">
            <div><dt>{t('dash.orders.requestDate')}</dt><dd>{formatDate(order.createdAt, language)}</dd></div>
            {order.paymentStatus && <div><dt>{t('dash.orders.payment')}</dt><dd>{statusText(order.paymentStatus, t)}</dd></div>}
            {order.buyerEmail && <div><dt>{t('dash.profile.email')}</dt><dd>{order.buyerEmail}</dd></div>}
            {order.buyerPhone && <div><dt>{t('dash.profile.phone')}</dt><dd>{order.buyerPhone}</dd></div>}
            {(order.buyerAddress || order.buyerCity) && <div><dt>{t('dash.orders.delivery')}</dt><dd>{[order.buyerAddress, order.buyerCity].filter(Boolean).join(', ') || '—'}</dd></div>}
            {order.deadline && <div><dt>{t('dash.orders.paymentDeadline')}</dt><dd>{formatDate(order.deadline, language)}</dd></div>}
          </dl>
        </div>
      )}
    </article>
  );
}

export default function SellerDashboard({
  title,
  roleLabel,
  activeSection,
  t,
  language = 'en',
  data,
  loading = false,
  error = '',
  handleApprove,
  handleDecline,
}) {
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [busyId, setBusyId] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [expandedId, setExpandedId] = useState('');
  const sellerData = data?.seller ?? data;
  const orders = buildSellerOrders(sellerData);
  const allOrders = orders.requests.concat(orders.awaitingPayment, orders.inProgress);
  const statusOptions = [...new Set(allOrders.map((order) => normalizeStatus(order.fulfillmentStatus || order.status)).filter(Boolean))];
  const hasDeadline = activeSection === 'orders' && allOrders.some((order) => order.deadline);

  const filterOrders = (list) => list.filter((order) => orderMatchesFilters(order, query, statusFilter, kindFilter));
  const visibleOrders = {
    requests: filterOrders(orders.requests),
    awaitingPayment: filterOrders(orders.awaitingPayment),
    inProgress: filterOrders(orders.inProgress),
  };
  const visibleCount = visibleOrders.requests.length + visibleOrders.awaitingPayment.length + visibleOrders.inProgress.length;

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
      await action(order.requestId);
    } finally {
      setBusyId('');
    }
  };

  if (!['orders', 'listings', 'auctions'].includes(activeSection)) {
    return (
      <DashboardSection title={title} subtitle={roleLabel}>
        <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} actions={sectionHasItemActions(activeSection)} />
      </DashboardSection>
    );
  }

  let content;
  if (loading) {
    content = <div className="seller-panel seller-loading">{t('common.loading')}</div>;
  } else if (error) {
    content = <div className="seller-panel seller-error">{error}</div>;
  } else if (activeSection === 'orders') {
    content = (
      <div className="seller-orders">
        <div className="seller-order-toolbar">
          <input type="search" className="seller-order-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('dash.orders.searchPlaceholder')} aria-label={t('dash.orders.searchLabel')} />
          <label className="seller-order-filter">
            <span>{t('dash.table.status')}</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">{t('common.all')}</option>
              {statusOptions.map((status) => <option key={status} value={status}>{statusText(status, t)}</option>)}
            </select>
          </label>
          <label className="seller-order-filter">
            <span>{t('dash.orders.type')}</span>
            <select value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
              <option value="all">{t('common.all')}</option>
              <option value="listing">{t('dash.nav.listings')}</option>
              <option value="auction">{t('dash.nav.auctions')}</option>
            </select>
          </label>
          <span className="seller-order-results">{visibleCount} {t('dash.orders.results')}</span>
        </div>
        {ORDER_SECTIONS.map((section) => {
          const sectionOrders = visibleOrders[section.key];
          const title = t(section.titleKey);
          const badge = t(section.badgeKey);
          const emptyMessage = allOrders.length === 0
            ? t('dash.common.emptyText')
            : t('dash.orders.noMatches');
          return (
            <section key={section.key} className="seller-order-section">
              <div className="seller-order-section-header">
                <h2>{title}</h2>
                <span className="seller-order-count">{badge} ({sectionOrders.length})</span>
              </div>
              {sectionOrders.length === 0 ? (
                <div className="seller-panel seller-empty"><p>{emptyMessage}</p></div>
              ) : (
                <div className="seller-orders-list">
                  {sectionOrders.map((order) => (
                    <SellerOrderCard
                      key={order.id}
                      order={order}
                      sectionKey={section.key}
                      t={t}
                      language={language}
                      busy={busyId === order.id}
                      expanded={expandedId === order.id}
                      currentTime={currentTime}
                      handleApprove={handleApprove}
                      handleDecline={handleDecline}
                      runAction={runAction}
                      onToggleDetails={() => toggleDetails(order.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  } else {
    let items = [];
    if (activeSection === 'listings') {
      items = sellerData?.listings ?? [];
    }
    if (activeSection === 'auctions') {
      items = sellerData?.auctions ?? [];
    }

    let emptyMessage = t('dash.listings.emptyTitle');
    if (activeSection === 'auctions') {
      emptyMessage = t('dash.auctions.emptyTitle');
    }

    content = (
      <section className="seller-items">
        {items.length === 0 ? (
          <SellerItemsEmpty message={emptyMessage} />
        ) : (
          <div className="seller-items-list">{items.map((item) => <SellerItemCard key={item.id} item={item} section={activeSection} t={t} language={language} />)}</div>
        )}
      </section>
    );
  }

  return (
    <DashboardSection title={title} subtitle={roleLabel}>
      {content}
    </DashboardSection>
  );
}
