'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { getAccessToken } from '@/api/client';
import { getDashboardStats } from '@/api/dashboard';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import StatCard from '../../../Dashboard/components/shared/StatCard';

const METRIC_KEYS = [
  { key: 'orders', labelKey: 'bd.stat.orders' },
  { key: 'deals', labelKey: 'bd.stat.deals' },
  { key: 'sales', labelKey: 'bd.stat.sales' },
  { key: 'purchases', labelKey: 'bd.stat.purchases' },
  { key: 'month', labelKey: 'bd.stat.month' },
  { key: 'requests', labelKey: 'bd.stat.requests' },
  { key: 'listings', labelKey: 'bd.stat.listings' },
  { key: 'auctions', labelKey: 'bd.stat.auctions' },
];

const METRIC_MAP = {
  balance: 'month',
  marketplace: 'listings',
};

function resolveMetric(raw) {
  const normalized = String(raw ?? '').trim().toLowerCase();
  const mapped = METRIC_MAP[normalized] ?? normalized;
  return METRIC_KEYS.some((item) => item.key === mapped) ? mapped : 'orders';
}

function itemAmount(item) {
  if (item?.total != null) return Number(item.total);
  const qty = Number(item?.acceptedQuantity ?? item?.requestedQuantity ?? item?.quantity ?? 0);
  const price = Number(
    item?.acceptedUnitPrice ?? item?.agreedUnitPrice ?? item?.unitPrice ?? item?.listingPriceAtRequest ?? 0,
  );
  return qty * price;
}

function periodDelta(points, pick) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const previous = Number(pick(points[points.length - 2]) ?? 0);
  const current = Number(pick(points[points.length - 1]) ?? 0);
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 1000) / 10;
  return {
    text: `${pct >= 0 ? '+' : ''}${pct}%`,
    tone: pct >= 0 ? 'positive' : 'negative',
  };
}

function buildView(metric, stats, format) {
  const { t, money, number, date } = format;
  const availability = stats.availability ?? {};
  const ordersAvailable = Boolean(availability.sellerOrders || availability.buyerOrders || availability.orders);
  const listingsAvailable = Boolean(availability.listings);
  const auctionsAvailable = Boolean(availability.auctions);
  const monthly = stats.chart?.monthly ?? [];
  const weekly = stats.chart?.weekly ?? [];
  const salesDelta = periodDelta(monthly, (point) => point.sales);
  const purchasesDelta = periodDelta(monthly, (point) => point.purchases);
  const ordersDelta = periodDelta(monthly, (point) => point.orders);

  const monthRows = monthly.map((point) => ({
    id: point.at,
    title: date(point.at, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    meta: `${number(point.orders ?? 0)} ${t('bd.chart.ordersUnit')}`,
    value: `${money(point.sales ?? 0)} / ${money(point.purchases ?? 0)}`,
  }));

  const buyerOrders = (stats.buyerRequests ?? []).map((item) => ({
    id: `b-${item.id}`,
    title: item.listingTitle || item.id,
    meta: [item.sellerName, item.status].filter(Boolean).join(' · '),
    value: money(itemAmount(item)),
    href: item.listingId ? `/listings/${encodeURIComponent(item.listingId)}` : '',
  }));

  const sellerOrders = (stats.sellerRequests ?? []).map((item) => ({
    id: `s-${item.id}`,
    title: item.listingTitle || item.id,
    meta: [item.buyerName, item.status].filter(Boolean).join(' · '),
    value: money(itemAmount(item)),
    href: item.listingId ? `/listings/${encodeURIComponent(item.listingId)}` : '',
  }));

  const auctionOrders = (stats.buyerAuctionOrders ?? []).map((item) => ({
    id: `a-${item.id}`,
    title: item.title || item.sourceId || item.id,
    meta: item.status ?? '',
    value: money(item.amount ?? 0),
    href: item.sourceId ? `/auctions/${encodeURIComponent(item.sourceId)}` : '',
  }));

  const views = {
    orders: {
      title: t('bd.stat.orders'),
      subtitle: t('bd.stat.ordersSub')
        .replace('{done}', stats.orders?.completed ?? 0)
        .replace('{pending}', stats.orders?.pending ?? 0),
      scope: t('bd.scope.overall'),
      available: ordersAvailable || auctionsAvailable,
      tone: 'green',
      section: 'orders',
      primaryLabel: t('bd.stat.orders'),
      primaryValue: number(stats.orders?.total ?? 0),
      primaryDelta: ordersDelta?.text ?? null,
      primaryTone: ordersDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.status.completed'),
      secondaryValue: number(stats.orders?.completed ?? 0),
      secondaryDelta: `${number(stats.orders?.pending ?? 0)} ${t('bd.status.pending')}`,
      secondaryTone: 'neutral',
      series: monthly.map((point) => Number(point.orders ?? 0)),
      facts: [
        { label: t('bd.stat.orders'), value: number(stats.orders?.total ?? 0) },
        { label: t('bd.status.completed'), value: number(stats.orders?.completed ?? 0) },
        { label: t('bd.status.pending'), value: number(stats.orders?.pending ?? 0) },
      ],
      rows: buyerOrders.concat(sellerOrders, auctionOrders),
    },
    deals: {
      title: t('bd.stat.deals'),
      subtitle: t('bd.stat.dealsSub')
        .replace('{buyer}', stats.deals?.asBuyer ?? 0)
        .replace('{seller}', stats.deals?.asSeller ?? 0),
      scope: t('bd.scope.overall'),
      available: ordersAvailable,
      tone: 'teal',
      section: 'orders',
      primaryLabel: t('bd.stat.deals'),
      primaryValue: number(stats.deals?.total ?? 0),
      secondaryLabel: t('bd.scope.selling'),
      secondaryValue: number(stats.deals?.asSeller ?? 0),
      secondaryDelta: `${number(stats.deals?.asBuyer ?? 0)} ${t('bd.scope.buying')}`,
      secondaryTone: 'positive',
      series: monthly.map((point) => Number(point.orders ?? 0)),
      facts: [
        { label: t('bd.stat.deals'), value: number(stats.deals?.total ?? 0) },
        { label: t('bd.scope.selling'), value: number(stats.deals?.asSeller ?? 0) },
        { label: t('bd.scope.buying'), value: number(stats.deals?.asBuyer ?? 0) },
      ],
      rows: monthRows,
    },
    sales: {
      title: t('bd.stat.sales'),
      subtitle: t('bd.stat.lifetime'),
      scope: t('bd.scope.selling'),
      available: ordersAvailable,
      tone: 'gold',
      section: 'orders',
      primaryLabel: t('bd.sales'),
      primaryValue: money(stats.totals?.sales ?? 0),
      primaryDelta: salesDelta?.text ?? null,
      primaryTone: salesDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.stat.month'),
      secondaryValue: money(stats.month?.sales ?? 0),
      series: monthly.map((point) => Number(point.sales ?? 0)),
      facts: [
        { label: t('bd.stat.lifetime'), value: money(stats.totals?.sales ?? 0) },
        { label: t('bd.stat.month'), value: money(stats.month?.sales ?? 0) },
        { label: t('bd.month.orders'), value: number(stats.month?.orders ?? 0) },
      ],
      rows: monthly.map((point) => ({
        id: point.at,
        title: date(point.at, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
        meta: `${number(point.orders ?? 0)} ${t('bd.chart.ordersUnit')}`,
        value: money(point.sales ?? 0),
      })),
    },
    purchases: {
      title: t('bd.stat.purchases'),
      subtitle: t('bd.stat.lifetime'),
      scope: t('bd.scope.buying'),
      available: ordersAvailable,
      tone: 'indigo',
      section: 'orders',
      primaryLabel: t('bd.purchases'),
      primaryValue: money(stats.totals?.purchases ?? 0),
      primaryDelta: purchasesDelta?.text ?? null,
      primaryTone: purchasesDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.stat.month'),
      secondaryValue: money(stats.month?.purchases ?? 0),
      series: monthly.map((point) => Number(point.purchases ?? 0)),
      facts: [
        { label: t('bd.stat.lifetime'), value: money(stats.totals?.purchases ?? 0) },
        { label: t('bd.stat.month'), value: money(stats.month?.purchases ?? 0) },
        { label: t('bd.stat.orders'), value: number(stats.orders?.total ?? 0) },
      ],
      rows: monthly.map((point) => ({
        id: point.at,
        title: date(point.at, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
        meta: `${number(point.orders ?? 0)} ${t('bd.chart.ordersUnit')}`,
        value: money(point.purchases ?? 0),
      })),
    },
    month: {
      title: t('bd.stat.month'),
      subtitle: t('bd.stat.monthSub'),
      scope: t('bd.scope.overall'),
      available: ordersAvailable,
      tone: 'rose',
      section: 'orders',
      primaryLabel: t('bd.sales'),
      primaryValue: money(stats.month?.sales ?? 0),
      primaryDelta: salesDelta?.text ?? null,
      primaryTone: salesDelta?.tone ?? 'neutral',
      secondaryLabel: t('bd.purchases'),
      secondaryValue: money(stats.month?.purchases ?? 0),
      secondaryDelta: purchasesDelta?.text ?? null,
      secondaryTone: purchasesDelta?.tone ?? 'neutral',
      series: weekly.map((point) => Number(point.sales ?? 0) + Number(point.purchases ?? 0)),
      facts: [
        { label: t('bd.sales'), value: money(stats.month?.sales ?? 0) },
        { label: t('bd.purchases'), value: money(stats.month?.purchases ?? 0) },
        { label: t('bd.month.orders'), value: number(stats.month?.orders ?? 0) },
        { label: t('bd.month.deals'), value: number(stats.month?.deals ?? 0) },
      ],
      rows: weekly.map((point) => ({
        id: point.at,
        title: date(point.end, { day: 'numeric', month: 'short' }),
        meta: `${number(point.orders ?? 0)} ${t('bd.chart.ordersUnit')}`,
        value: `${money(point.sales ?? 0)} / ${money(point.purchases ?? 0)}`,
      })),
    },
    requests: {
      title: t('bd.stat.requests'),
      subtitle: t('bd.stat.requestsSub'),
      scope: t('bd.scope.selling'),
      available: ordersAvailable,
      tone: 'orange',
      section: 'orders',
      primaryLabel: t('bd.stat.requests'),
      primaryValue: number(stats.pendingRequests ?? 0),
      secondaryLabel: t('bd.stat.orders'),
      secondaryValue: number((stats.sellerRequests ?? []).length),
      series: weekly.map((point) => Number(point.orders ?? 0)),
      facts: [
        { label: t('bd.stat.requests'), value: number(stats.pendingRequests ?? 0) },
        { label: t('bd.stat.orders'), value: number((stats.sellerRequests ?? []).length) },
      ],
      rows: (stats.incoming ?? []).map((req) => ({
        id: req.id,
        title: req.title || req.id,
        meta: req.buyerName || '',
        value: `${number(req.quantity ?? 0)} ${req.unit ?? ''}`.trim(),
      })),
    },
    listings: {
      title: t('bd.stat.listings'),
      subtitle: t('bd.stat.listingsSub'),
      scope: t('bd.scope.selling'),
      available: listingsAvailable,
      tone: 'cyan',
      section: 'listings',
      primaryLabel: t('bd.stat.listings'),
      primaryValue: number(stats.activeListings ?? 0),
      secondaryLabel: t('nav.myListings'),
      secondaryValue: number((stats.myListings ?? []).length),
      series: monthly.map((point) => Number(point.sales ?? 0)),
      facts: [
        { label: t('bd.stat.listings'), value: number(stats.activeListings ?? 0) },
        { label: t('nav.myListings'), value: number((stats.myListings ?? []).length) },
      ],
      rows: (stats.myListings ?? []).map((item) => ({
        id: item.id,
        title: item.title || item.id,
        meta: item.status ?? '',
        value: item.priceValue != null
          ? `${number(item.priceValue)} ${t('auc.unit.egp')} ${item.unit ?? ''}`.trim()
          : item.price != null
            ? `${item.price} ${t('auc.unit.egp')} ${item.unit ?? ''}`.trim()
            : '—',
        href: item.id ? `/listings/${encodeURIComponent(item.id)}` : '',
      })),
    },
    auctions: {
      title: t('bd.stat.auctions'),
      subtitle: t('bd.stat.auctionsSub'),
      scope: t('bd.scope.selling'),
      available: auctionsAvailable,
      tone: 'blue',
      section: 'auctions',
      primaryLabel: t('bd.stat.auctions'),
      primaryValue: number(stats.activeAuctions ?? 0),
      secondaryLabel: t('bd.nav.auctions'),
      secondaryValue: number((stats.myAuctions ?? []).length),
      series: monthly.map((point) => Number(point.orders ?? 0)),
      facts: [
        { label: t('bd.stat.auctions'), value: number(stats.activeAuctions ?? 0) },
        { label: t('bd.nav.auctions'), value: number((stats.myAuctions ?? []).length) },
      ],
      rows: (stats.myAuctions ?? []).map((item) => ({
        id: item.id,
        title: item.title || item.id,
        meta: item.endAt ? date(item.endAt, { day: 'numeric', month: 'short' }) : '',
        value: [item.status, item.currentBid != null ? money(item.currentBid) : ''].filter(Boolean).join(' · '),
        href: item.id ? `/auctions/${encodeURIComponent(item.id)}` : '',
      })),
    },
  };

  return views[metric] ?? views.orders;
}

export default function StatDetailsClient({ metric }) {
  const activeMetric = resolveMetric(metric);
  const router = useRouter();
  const { t, lang } = usePreferences();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    if (!getAccessToken()) {
      router.replace(`/login?next=/dashboard/stats/${encodeURIComponent(activeMetric)}`);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await getDashboardStats();
      setStats(response?.data ?? null);
    } catch (err) {
      if (err?.status === 401) {
        router.replace(`/login?next=/dashboard/stats/${encodeURIComponent(activeMetric)}`);
        return;
      }
      setError(err?.message || t('dash.common.noData'));
    } finally {
      setLoading(false);
    }
  }, [activeMetric, router, t]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const dateLocale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  const numFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const currency = t('auc.unit.egp');
  const format = {
    t,
    number: (value) => numFormat.format(Number(value ?? 0)),
    money: (value) => `${numFormat.format(Number(value ?? 0))} ${currency}`,
    date: (value, options = { day: 'numeric', month: 'short' }) =>
      new Intl.DateTimeFormat(dateLocale, options).format(new Date(value)),
  };

  const view = stats ? buildView(activeMetric, stats, format) : null;

  return (
    <main className="db-statsPage">
      <div className="db-statsTop">
        <Link href="/dashboard" className="db-actionBtn">{t('bd.nav.home')}</Link>
        {view?.section && (
          <Link href={`/dashboard?section=${view.section}`} className="db-actionBtn db-actionPrimary">{t('bd.req.viewAll')}</Link>
        )}
      </div>

      <nav className="db-statsTabs" aria-label={t('bd.chart.overview')}>
        {METRIC_KEYS.map((item) => (
          <Link key={item.key} href={`/dashboard/stats/${item.key}`} className={`db-statsTab ${item.key === activeMetric ? 'db-statsTabActive' : ''}`}>
            {t(item.labelKey)}
          </Link>
        ))}
      </nav>

      {loading && (
        <div className="db-section">
          <p className="db-chartNote">{t('bd.req.working')}</p>
        </div>
      )}

      {!loading && error && (
        <div className="db-section">
          <p className="db-notice db-notice_error">{error}</p>
          <button type="button" className="db-actionBtn db-actionPrimary" onClick={loadStats}>{t('dash.common.viewDetails')}</button>
        </div>
      )}

      {!loading && !error && view && (
        <div className="db-statsBody">
          <section className="db-statsHero">
            <div className="db-statsHeroCard">
              <StatCard title={view.title} subtitle={view.subtitle} scope={view.scope} tone={view.tone} primaryLabel={view.primaryLabel} primaryValue={view.primaryValue} primaryDelta={view.primaryDelta} primaryTone={view.primaryTone} secondaryLabel={view.secondaryLabel} secondaryValue={view.secondaryValue} secondaryDelta={view.secondaryDelta} secondaryTone={view.secondaryTone} series={view.series} available={view.available} unavailableText="—" />
            </div>

            <div className="db-statsSummary">
              <div className="db-statsHead">
                <h1 className="db-title">{view.title}</h1>
                <p className="db-sectionSub">{view.subtitle}</p>
              </div>
              <dl className="db-statsFacts">
                {view.facts.map((fact) => (
                  <div key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd>{view.available ? fact.value : '—'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section className="db-section">
            <div className="db-sectionHead">
              <h2 className="db-sectionTitle">{view.title}</h2>
              <span className="db-countBadge">{format.number(view.rows.length)}</span>
            </div>

            {view.rows.length > 0 ? (
              <ul className="db-statsList">
                {view.rows.map((row) => (
                  <li key={row.id} className="db-statsRow">
                    <div className="db-statsRowInfo">
                      {row.href ? (
                        <Link href={row.href} className="db-requestTitle">{row.title}</Link>
                      ) : (
                        <strong>{row.title}</strong>
                      )}
                      {row.meta && <span>{row.meta}</span>}
                    </div>
                    <b className="db-statsRowValue">{row.value}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="db-chartNote">{view.available ? t('dash.common.noData') : t('bd.unavailableHint')}</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
