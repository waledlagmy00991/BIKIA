import styles from './HomeSections.module.css';

function trendChip(trend, t) {
  if (!trend) return null;
  const { recent, prior } = trend;
  if (prior > 0) {
    const delta = Math.round(((recent - prior) / prior) * 100);
    if (delta === 0) return { text: '0%', tone: 'flat' };
    return { text: `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}%`, tone: delta > 0 ? 'up' : 'down' };
  }
  return recent > 0 ? { text: t('h.stats.trendNew'), tone: 'up' } : null;
}

export default function StatChart({ series, trend, t }) {
  const points = Array.isArray(series) && series.length > 1 ? series : null;
  if (!points) return null;
  const max = Math.max(...points, 0);
  const chip = trendChip(trend, t);
  const lastIndex = points.length - 1;
  return (
    <div className={styles.statTrend}>
      <div className={styles.statChart} aria-hidden>
        {points.map((value, index) => (
          <span key={index} className={index === lastIndex ? `${styles.statBar} ${styles.statBarLast}` : styles.statBar} style={{ height: `${max > 0 ? Math.max(8, Math.round((value / max) * 100)) : 8}%` }} />
        ))}
      </div>
      <div className={styles.statTrendRow}>
        {chip && <span className={`${styles.statChip} ${styles[`statChip_${chip.tone}`]}`} title={t('h.stats.trendHint')}>{chip.text}</span>}
        <span className={styles.statTrendNote}>{t('h.stats.trend')}</span>
      </div>
    </div>
  );
}
