const OVERVIEW_VALUES = {
  SELLER: { month: 12450, total: 98760 },
  BUYER: { month: 8320, total: 54120 },
  SELLER_BUYER: { month: 20770, total: 152880 },
  OWNER_COMPANY: { month: 38640, total: 294750 },
  COMPANY_OWNER: { month: 38640, total: 294750 },
  ADMIN_COMPANY: { month: 18420, total: 136500 },
  COMPANY_ADMIN: { month: 18420, total: 136500 },
  ADMIN_WEBSITE: { month: 52680, total: 412900 },
  PLATFORM_ADMIN: { month: 52680, total: 412900 },
  SUPPORT: { month: 52680, total: 412900 },
  DRIVER: { month: 9680, total: 72640 },
};

const CHART_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const CHART_POINTS = '48,184 178,169 308,150 438,128 568,102 698,76';

function valuesForRole(role) {
  const roleKey = String(role ?? '').toUpperCase();

  return OVERVIEW_VALUES[roleKey] ?? OVERVIEW_VALUES.SELLER;
}

export default function OverviewSection({ t, role = 'SELLER' }) {
  const values = valuesForRole(role);
  const metrics = [
    { key: 'thisMonth', labelKey: 'dash.seller.thisMonth', value: values.month },
    { key: 'totalMoney', labelKey: 'dash.seller.totalMoney', value: values.total },
  ];

  return (
    <div className="seller-overview">
      <section className="seller-metrics" aria-label={t('dash.nav.overview')}>
        {metrics.map((metric) => (
          <article className="seller-metric-card" key={metric.key}>
            <span>{t(metric.labelKey)}</span>
            <strong>{metric.value.toLocaleString('en-US')}</strong>
          </article>
        ))}
      </section>
      <section className="seller-performance" aria-label={t('dash.seller.performance')}>
        <h2>{t('dash.seller.performance')}</h2>
        <p>{t('dash.seller.performanceHint')}</p>
        <svg viewBox="0 0 746 250" role="img" aria-label={t('dash.seller.performance')}>
          {[40, 80, 120, 160, 200].map((position) => (
            <line className="seller-chart-grid" key={`grid-${position}`} x1="48" y1={position} x2="698" y2={position} />
          ))}
          <line className="seller-chart-axis" x1="48" y1="200" x2="698" y2="200" />
          <line className="seller-chart-axis" x1="48" y1="200" x2="48" y2="40" />
          <polyline className="seller-chart-line" points={CHART_POINTS} fill="none" />
          {CHART_MONTHS.map((month, index) => (
            <text className="seller-chart-label" key={month} x={48 + index * 130} y="234" textAnchor="middle">
              {month}
            </text>
          ))}
        </svg>
      </section>
    </div>
  );
}
