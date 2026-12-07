'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { ensureAccessToken } from '../../../../../web/api/client';
import { getDashboardStats } from '../../../../../web/api/dashboard';
import StatCard from '../../StatCard';

const CHART_W = 680;
const CHART_H = 240;
const PAD = { top: 20, right: 20, bottom: 34, left: 52 };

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

function smoothPath(coords) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M${coords[0].x},${coords[0].y}`;
  let path = `M${coords[0].x},${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const curr = coords[i];
    const next = coords[i + 1];
    const cx = Number(((curr.x + next.x) / 2).toFixed(2));
    path += ` C${cx},${curr.y} ${cx},${next.y} ${next.x},${next.y}`;
  }
  return path;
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
      tone: 'amber',
      section: 'orders',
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
      tone: 'blue',
      section: 'orders',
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
      tone: 'slate',
      section: 'listings',
    },
  ];
}

function metricRouteKey(key) {
  if (key === 'balance') return 'month';
  if (key === 'marketplace') return 'listings';
  return key || 'orders';
}

function OverviewPerformanceChart({ stats, t, language }) {
  const [range, setRange] = useState('monthly');
  const [metric, setMetric] = useState('overview');
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const points = useMemo(() => (Array.isArray(stats?.chart?.[range]) ? stats.chart[range] : []), [stats, range]);
  const available = Boolean(
    stats?.availability?.orders || stats?.availability?.buyerOrders || stats?.availability?.sellerOrders,
  );

  const seriesList = useMemo(() => {
    if (metric === 'orders') {
      return [{ key: 'orders', label: t('bd.orders'), color: '#6ba7e8' }];
    }
    return [
      { key: 'sales', label: t('bd.sales'), color: '#d9a84e' },
      { key: 'purchases', label: t('bd.purchases'), color: '#6ba7e8' },
    ];
  }, [metric, t]);

  const model = useMemo(() => {
    const innerW = CHART_W - PAD.left - PAD.right;
    const innerH = CHART_H - PAD.top - PAD.bottom;
    const rawMax = Math.max(
      0,
      ...seriesList.flatMap((s) => points.map((pt) => Number(pt[s.key] ?? 0))),
    );
    const top = rawMax > 0 ? Math.ceil(rawMax * 1.15) : 4;
    const count = points.length;
    const xAt = (idx) => PAD.left + (count <= 1 ? innerW / 2 : (idx / (count - 1)) * innerW);
    const yAt = (val) => PAD.top + innerH - (val / top) * innerH;
    const plotted = seriesList.map((s) => {
      const coords = points.map((pt, idx) => ({
        x: Number(xAt(idx).toFixed(2)),
        y: Number(yAt(Number(pt[s.key] ?? 0)).toFixed(2)),
      }));
      const line = smoothPath(coords);
      const area = coords.length >= 2
        ? `${line} L${coords[coords.length - 1].x},${PAD.top + innerH} L${coords[0].x},${PAD.top + innerH} Z`
        : '';
      return { ...s, coords, line, area };
    });
    return { innerH, top, xAt, yAt, plotted, hasData: rawMax > 0 && count > 0 };
  }, [points, seriesList]);

  const formatLabel = (point) => {
    const raw = range === 'monthly' ? point.at : point.end;
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(
      locale,
      range === 'monthly' ? { month: 'short', timeZone: 'UTC' } : { day: 'numeric', month: 'short' },
    ).format(d);
  };

  return (
    <section className="seller-panel seller-performance" aria-label={t('bd.chart.title')}>
      <div className="bikia-ov-chartHead">
        <div>
          <h2>{t('bd.chart.title')}</h2>
          <p>{t('bd.chart.sub')}</p>
        </div>
        {available && (
          <div className="bikia-ov-controls">
            <div className="bikia-ov-seg" role="group" aria-label={t('bd.chart.metric')}>
              {[
                ['overview', t('bd.chart.overview')],
                ['orders', t('bd.orders')],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="bikia-ov-segBtn"
                  aria-pressed={metric === key}
                  onClick={() => setMetric(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="bikia-ov-seg" role="group" aria-label={t('bd.chart.range')}>
              {['monthly', 'weekly'].map((key) => (
                <button
                  key={key}
                  type="button"
                  className="bikia-ov-segBtn"
                  aria-pressed={range === key}
                  onClick={() => setRange(key)}
                >
                  {t(`bd.chart.${key}`)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {!available || !points.length ? (
        <p className="bikia-ov-empty">{t('bd.chart.unavailable')}</p>
      ) : (
        <>
          <div dir="ltr" className="bikia-ov-plot">
            <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="img" aria-label={t('bd.chart.title')}>
              <defs>
                {model.plotted.map((s) => (
                  <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={s.color} stopOpacity="0" />
                  </linearGradient>
                ))}
              </defs>
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const value = model.top * ratio;
                const y = model.yAt(value);
                return (
                  <g key={ratio}>
                    <line className="seller-chart-grid" x1={PAD.left} y1={y} x2={CHART_W - PAD.right} y2={y} />
                    <text className="seller-chart-label" x={PAD.left - 8} y={y + 4} textAnchor="end">
                      {compact.format(Math.round(value))}
                    </text>
                  </g>
                );
              })}
              <line className="seller-chart-axis" x1={PAD.left} y1={PAD.top + model.innerH} x2={CHART_W - PAD.right} y2={PAD.top + model.innerH} />
              <line className="seller-chart-axis" x1={PAD.left} y1={PAD.top + model.innerH} x2={PAD.left} y2={PAD.top} />
              {points.map((pt, idx) => (
                <text key={pt.at ?? idx} className="seller-chart-label" x={model.xAt(idx)} y={CHART_H - 10} textAnchor="middle">
                  {formatLabel(pt)}
                </text>
              ))}
              {model.hasData &&
                model.plotted.map((s) => (
                  <g key={s.key}>
                    {s.area && <path d={s.area} fill={`url(#${uid}-${s.key})`} />}
                    <path d={s.line} fill="none" stroke={s.color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    {s.coords.map((pt, idx) => (
                      <circle key={idx} cx={pt.x} cy={pt.y} r="3.5" fill={s.color} />
                    ))}
                  </g>
                ))}
            </svg>
            {!model.hasData && <p className="bikia-ov-empty">{t('bd.chart.emptyText')}</p>}
          </div>
          <ul className="bikia-ov-legend">
            {model.plotted.map((s) => (
              <li key={s.key}>
                <i style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const DONUT_R = 58;
const DONUT_C = 2 * Math.PI * DONUT_R;
const DONUT_SIZE = 190;
const DONUT_CENTER = DONUT_SIZE / 2;

const DONUT_SEGMENTS = [
  { key: 'pending', statuses: ['pending'], color: '#d9a84e', labelKey: 'bd.status.pending' },
  { key: 'processing', statuses: ['accepted'], color: '#6ba7e8', labelKey: 'bd.status.processing' },
  { key: 'completed', statuses: ['paid'], color: '#4cae7f', labelKey: 'bd.status.completed' },
  { key: 'rejected', statuses: ['rejected'], color: '#e0655f', labelKey: 'bd.status.rejected' },
  { key: 'cancelled', statuses: ['cancelled', 'expired'], color: '#9aa5b8', labelKey: 'bd.status.cancelled' },
];

function buildDonutSegments(stats) {
  const requests = [...(stats?.buyerRequests ?? []), ...(stats?.sellerRequests ?? [])];
  const counts = Object.fromEntries(DONUT_SEGMENTS.map((seg) => [seg.key, 0]));
  for (const request of requests) {
    const status = String(request?.status ?? '');
    const segment = DONUT_SEGMENTS.find((seg) => seg.statuses.includes(status));
    if (segment) counts[segment.key] += 1;
  }
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  if (total === 0) return { segments: [], total: 0 };
  let offset = 0;
  const segments = DONUT_SEGMENTS
    .filter((seg) => counts[seg.key] > 0)
    .map((seg) => {
      const fraction = counts[seg.key] / total;
      const item = {
        ...seg,
        count: counts[seg.key],
        pct: Math.round(fraction * 1000) / 10,
        dash: `${fraction * DONUT_C} ${DONUT_C}`,
        offset: -offset * DONUT_C,
      };
      offset += fraction;
      return item;
    });
  return { segments, total };
}

function OrderStatusDonut({ stats, t, language }) {
  const { segments, total } = useMemo(() => buildDonutSegments(stats), [stats]);
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const pctFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const countFmt = new Intl.NumberFormat(locale);
  const available = Boolean(
    stats?.availability?.orders || stats?.availability?.buyerOrders || stats?.availability?.sellerOrders,
  );

  return (
    <section className="seller-panel bikia-donut" aria-label={t('bd.donut.title')}>
      <div className="bikia-ov-chartHead">
        <div>
          <h2>{t('bd.donut.title')}</h2>
          <p>{t('bd.donut.sub')}</p>
        </div>
      </div>
      {!available || total === 0 ? (
        <p className="bikia-ov-empty">{t('bd.donut.empty')}</p>
      ) : (
        <div className="bikia-donutBody">
          <div dir="ltr" className="bikia-donutChart">
            <svg viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} role="img" aria-label={t('bd.donut.title')}>
              <circle
                cx={DONUT_CENTER}
                cy={DONUT_CENTER}
                r={DONUT_R}
                fill="none"
                stroke="var(--line, #e5e9f2)"
                strokeWidth="14"
              />
              <g transform={`rotate(-90 ${DONUT_CENTER} ${DONUT_CENTER})`}>
                {segments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx={DONUT_CENTER}
                    cy={DONUT_CENTER}
                    r={DONUT_R}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={seg.dash}
                    strokeDashoffset={seg.offset}
                    strokeLinecap="butt"
                  />
                ))}
              </g>
              <text
                x={DONUT_CENTER}
                y={DONUT_CENTER - 4}
                textAnchor="middle"
                className="bikia-donutTotal"
              >
                {countFmt.format(total)}
              </text>
              <text
                x={DONUT_CENTER}
                y={DONUT_CENTER + 16}
                textAnchor="middle"
                className="bikia-donutLabel"
              >
                {t('bd.donut.total')}
              </text>
            </svg>
          </div>
          <ul className="bikia-donutLegend">
            {segments.map((seg) => (
              <li key={seg.key}>
                <i style={{ background: seg.color }} aria-hidden="true" />
                <span className="bikia-donutName">{t(seg.labelKey)}</span>
                <b>{countFmt.format(seg.count)}</b>
                <span className="bikia-donutPct">{pctFmt.format(seg.pct)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default function OverviewSection({ t, role = 'SELLER', data = null, stats: propStats = null, language = 'en', onSelectCard }) {
  const initialStats = propStats ?? data?.overview?.statsData ?? (data?.orders ? data : null);
  const [liveStats, setLiveStats] = useState(initialStats);

  useEffect(() => {
    if (propStats || data?.orders) {
      setLiveStats(propStats ?? data);
      return undefined;
    }
    let live = true;
    ensureAccessToken().then((token) => {
      if (!live || !token) return;
      getDashboardStats()
        .then((res) => {
          if (live && res?.data) setLiveStats(res.data);
        })
        .catch(() => {});
    });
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
      <div className="bikia-ov-bottom">
        <OverviewPerformanceChart stats={liveStats} t={t} language={language} />
        <OrderStatusDonut stats={liveStats} t={t} language={language} />
      </div>
    </div>
  );
}
