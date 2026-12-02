'use client';

import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../../../web/api/client';
import { getDashboardStats } from '../../../../../web/api/dashboard';
import StatCard from '../../StatCard';

function formatMoney(value, language, currency) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num)} ${currency}`;
}

function formatCount(value, language) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num);
}

function growthLabel(points, pick) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const prev = Number(pick(points[points.length - 2]) ?? 0);
  const curr = Number(pick(points[points.length - 1]) ?? 0);
  if (!Number.isFinite(prev) || !Number.isFinite(curr) || prev <= 0) return null;
  const pct = Math.round(((curr - prev) / prev) * 1000) / 10;
  return {
    text: `${pct >= 0 ? '+' : ''}${pct}%`,
    tone: pct >= 0 ? 'positive' : 'negative',
  };
}

function buildCards(stats, t, language) {
  if (!stats) return [];
  const currency = t('auc.unit.egp');
  const monthly = stats.chart?.monthly ?? [];
  const salesDelta = growthLabel(monthly, (p) => p.sales);
  const purchasesDelta = growthLabel(monthly, (p) => p.purchases);
  const ordersDelta = growthLabel(monthly, (p) => p.orders);
  const ordersOk = Boolean(stats.availability?.orders || stats.availability?.buyerOrders || stats.availability?.sellerOrders);

  return [
    {
      key: 'balance',
      title: t('bd.stat.month'),
      subtitle: t('bd.stat.monthSub'),
      primaryLabel: t('bd.sales'),
      primaryValue: formatMoney(stats.month?.sales, language, currency),
      primaryDelta: salesDelta?.text ?? null,
      primaryTone: salesDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.purchases'),
      secondaryValue: formatMoney(stats.month?.purchases, language, currency),
      secondaryDelta: purchasesDelta?.text ?? null,
      secondaryTone: purchasesDelta?.tone ?? 'neutral',
      series: monthly.map((p) => Number(p.sales ?? 0) + Number(p.purchases ?? 0)),
      available: ordersOk,
      tone: 'rose',
      section: 'orders',
      facts: [
        { label: t('bd.stat.sales'), value: formatMoney(stats.totals?.sales, language, currency) },
        { label: t('bd.stat.purchases'), value: formatMoney(stats.totals?.purchases, language, currency) },
        { label: t('bd.month.orders'), value: formatCount(stats.month?.orders, language) },
        { label: t('bd.month.deals'), value: formatCount(stats.month?.deals, language) },
      ],
    },
    {
      key: 'orders',
      title: t('bd.stat.orders'),
      subtitle: t('bd.scope.overall'),
      primaryLabel: t('bd.stat.orders'),
      primaryValue: formatCount(stats.orders?.total, language),
      primaryDelta: ordersDelta?.text ?? null,
      primaryTone: ordersDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.stat.deals'),
      secondaryValue: formatCount(stats.deals?.total, language),
      secondaryDelta: stats.pendingRequests != null ? `${formatCount(stats.pendingRequests, language)} ${t('bd.status.pending')}` : null,
      secondaryTone: 'neutral',
      series: monthly.map((p) => Number(p.orders ?? 0)),
      available: ordersOk,
      tone: 'green',
      section: 'orders',
      facts: [
        { label: t('bd.stat.orders'), value: formatCount(stats.orders?.total, language) },
        { label: t('bd.status.completed'), value: formatCount(stats.orders?.completed, language) },
        { label: t('bd.status.pending'), value: formatCount(stats.orders?.pending, language) },
        { label: t('bd.stat.deals'), value: formatCount(stats.deals?.total, language) },
      ],
    },
    {
      key: 'marketplace',
      title: t('bd.stat.listings'),
      subtitle: t('bd.scope.selling'),
      primaryLabel: t('bd.stat.listings'),
      primaryValue: formatCount(stats.activeListings, language),
      secondaryLabel: t('bd.stat.auctions'),
      secondaryValue: formatCount(stats.activeAuctions, language),
      secondaryDelta: stats.pendingRequests != null ? `${formatCount(stats.pendingRequests, language)} ${t('bd.req.title')}` : null,
      secondaryTone: 'positive',
      series: monthly.map((p) => Number(p.sales ?? 0)),
      available: Boolean(stats.availability?.listings || stats.availability?.auctions),
      tone: 'cyan',
      section: 'listings',
      facts: [
        { label: t('bd.stat.listings'), value: formatCount(stats.activeListings, language) },
        { label: t('bd.stat.auctions'), value: formatCount(stats.activeAuctions, language) },
        { label: t('bd.stat.requests'), value: formatCount(stats.pendingRequests, language) },
      ],
    },
  ];
}

function metricRouteKey(key) {
  if (key === 'balance') return 'month';
  if (key === 'marketplace') return 'listings';
  return key || 'orders';
}

export default function OverviewSection({ t, role = 'SELLER', data = null, stats: propStats = null, language = 'en', onSelectCard }) {
  const initialStats = propStats ?? data?.overview?.statsData ?? (data?.orders ? data : null);
  const [liveStats, setLiveStats] = useState(initialStats);

  useEffect(() => {
    if (propStats || data?.orders) {
      setLiveStats(propStats ?? data);
      return undefined;
    }
    if (!getAccessToken()) return undefined;
    let live = true;
    getDashboardStats()
      .then((res) => {
        if (live && res?.data) setLiveStats(res.data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [propStats, data]);

  const externalCards = Array.isArray(data?.stats) ? data.stats : null;
  const cards = externalCards
    ? externalCards.map((item) => ({
        key: item.key ?? item.label,
        title: item.title ?? (item.labelKey ? t(item.labelKey) : item.label),
        subtitle: item.subtitle ?? item.scope ?? '',
        primaryLabel: item.primaryLabel ?? (item.labelKey ? t(item.labelKey) : item.label),
        primaryValue: item.primaryValue ?? item.value,
        primaryDelta: item.primaryDelta,
        primaryTone: item.primaryTone ?? 'positive',
        secondaryLabel: item.secondaryLabel,
        secondaryValue: item.secondaryValue,
        secondaryDelta: item.secondaryDelta,
        secondaryTone: item.secondaryTone,
        series: item.series,
        available: item.available !== false,
        tone: item.tone,
      }))
    : buildCards(liveStats, t, language);

  const handleCardClick = (card) => {
    onSelectCard?.(card);
    if (typeof window !== 'undefined') {
      window.location.assign(`/dashboard/stats/${encodeURIComponent(metricRouteKey(card.key))}`);
    }
  };

  return (
    <div className="seller-overview" data-role={role}>
      <section className="bikia-stat-grid" aria-label={t('dash.nav.overview')}>
        {cards.length > 0 ? (
          cards.map((card) => (
            <StatCard
              key={card.key}
              title={card.title}
              subtitle={card.subtitle}
              primaryLabel={card.primaryLabel}
              primaryValue={card.primaryValue}
              primaryDelta={card.primaryDelta}
              primaryTone={card.primaryTone}
              secondaryLabel={card.secondaryLabel}
              secondaryValue={card.secondaryValue}
              secondaryDelta={card.secondaryDelta}
              secondaryTone={card.secondaryTone}
              series={card.series}
              available={card.available}
              tone={card.tone}
              onClick={() => handleCardClick(card)}
            />
          ))
        ) : (
          <StatCard
            title={t('dash.nav.overview')}
            subtitle={t('bd.unavailableHint')}
            primaryLabel={t('bd.stat.orders')}
            available={false}
          />
        )}
      </section>
    </div>
  );
}
