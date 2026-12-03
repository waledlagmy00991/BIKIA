'use client';

import { useMemo, useState } from 'react';
import s from './ProfileClient.module.css';

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function toIsoDay(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLevel(count, maxCount) {
  if (!count || count <= 0) return 0;
  if (maxCount <= 1) return 4;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export default function ActivityHeatmap({ data = [], lang = 'en', title }) {
  const isAr = lang === 'ar';
  const currentYear = new Date().getFullYear();
  const [period, setPeriod] = useState('rolling');
  const [hovered, setHovered] = useState(null);

  const countMap = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(data) ? data : []) {
      if (item?.date) map.set(item.date, Number(item.count) || 0);
    }
    return map;
  }, [data]);

  const { weeks, monthLabels, totalCount, maxCount } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let startDate;
    let endDate;

    if (period === 'rolling') {
      endDate = new Date(today);
      startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 364);
    } else {
      const yr = Number(period);
      startDate = new Date(yr, 0, 1);
      endDate = yr === currentYear ? new Date(today) : new Date(yr, 11, 31);
    }

    const alignedStart = new Date(startDate);
    alignedStart.setDate(alignedStart.getDate() - alignedStart.getDay());

    const builtWeeks = [];
    const labels = [];
    let total = 0;
    let max = 0;
    let lastMonth = -1;

    const cursor = new Date(alignedStart);
    let weekIdx = 0;

    while (cursor <= endDate || weekIdx < 52) {
      if (cursor > endDate && weekIdx >= 52) break;
      const days = [];
      for (let d = 0; d < 7; d++) {
        const cellDate = new Date(cursor);
        const inRange = cellDate >= startDate && cellDate <= endDate;
        const iso = toIsoDay(cellDate);
        const count = inRange ? (countMap.get(iso) ?? 0) : -1;
        if (count > 0) total += count;
        if (count > max) max = count;

        if (d === 0 && inRange) {
          const m = cellDate.getMonth();
          if (m !== lastMonth) {
            labels.push({
              weekIdx,
              label: (isAr ? MONTHS_AR : MONTHS_EN)[m],
            });
            lastMonth = m;
          }
        }

        days.push({
          iso,
          inRange,
          count: Math.max(0, count),
          dateObj: cellDate,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
      builtWeeks.push(days);
      weekIdx++;
      if (weekIdx > 54) break;
    }

    return { weeks: builtWeeks, monthLabels: labels, totalCount: total, maxCount: max };
  }, [countMap, currentYear, isAr, period]);

  const periods = [
    { id: 'rolling', label: isAr ? 'آخر ١٢ شهراً' : 'Last 12 Months' },
    { id: String(currentYear), label: String(currentYear) },
    { id: String(currentYear - 1), label: String(currentYear - 1) },
  ];

  const dayNames = isAr
    ? ['', 'إثنين', '', 'أربعاء', '', 'جمعة', '']
    : ['', 'Mon', '', 'Wed', '', 'Fri', ''];

  const formatTooltipDate = (d) =>
    d.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  return (
    <section className={s.heatmapCard} aria-label={title || (isAr ? 'النشاط' : 'Activity')}>
      <div className={s.heatmapHead}>
        <div className={s.heatmapTitleWrap}>
          <h3 className={s.heatmapTitle}>{title || (isAr ? 'النشاط على المنصة' : 'Contributions & Activity')}</h3>
          <span className={s.heatmapSub}>
            {isAr
              ? `${totalCount.toLocaleString('ar-EG')} نشاط مسجل`
              : `${totalCount.toLocaleString('en-US')} recorded actions`}
          </span>
        </div>
        <div className={s.heatmapPeriods} role="tablist" aria-label="Activity timeframe">
          {periods.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={period === p.id} className={`${s.heatmapPeriodBtn} ${period === p.id ? s.heatmapPeriodActive : ''}`} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.heatmapScroll}>
        <div className={s.heatmapBody}>
          <div className={s.heatmapMonthRow}>
            <span className={s.heatmapDaySpacer} />
            <div className={s.heatmapMonthsTrack} style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
              {monthLabels.map((m) => (
                <span key={`${m.weekIdx}-${m.label}`} className={s.heatmapMonthLabel} style={{ gridColumnStart: m.weekIdx + 1 }}>
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          <div className={s.heatmapGridWrap}>
            <div className={s.heatmapDayCol}>
              {dayNames.map((dn, idx) => (
                <span key={idx} className={s.heatmapDayLabel}>
                  {dn}
                </span>
              ))}
            </div>

            <div className={s.heatmapWeeksGrid} style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className={s.heatmapWeekCol}>
                  {week.map((day) => {
                    const lvl = day.inRange ? getLevel(day.count, maxCount) : -1;
                    const label = day.inRange
                      ? `${day.count} ${isAr ? 'نشاط في' : 'actions on'} ${formatTooltipDate(day.dateObj)}`
                      : undefined;
                    return (
                      <button key={day.iso} type="button" disabled={!day.inRange} className={`${s.heatmapCell} ${lvl >= 0 ? s[`hmLvl${lvl}`] : s.hmEmpty}`} aria-label={label} onMouseEnter={() => day.inRange && setHovered(day)} onMouseLeave={() => setHovered(null)} onFocus={() => day.inRange && setHovered(day)} onBlur={() => setHovered(null)} />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={s.heatmapFoot}>
        <span className={s.heatmapHoverInfo}>
          {hovered
            ? isAr
              ? `${hovered.count} نشاط في ${formatTooltipDate(hovered.dateObj)}`
              : `${hovered.count} ${hovered.count === 1 ? 'action' : 'actions'} on ${formatTooltipDate(hovered.dateObj)}`
            : isAr
              ? 'مرّر المؤشر على أي يوم لعرض التفاصيل'
              : 'Hover a day to inspect activity'}
        </span>
        <div className={s.heatmapLegend}>
          <span>{isAr ? 'أقل' : 'Less'}</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span key={lvl} className={`${s.heatmapLegendCell} ${s[`hmLvl${lvl}`]}`} />
          ))}
          <span>{isAr ? 'أكثر' : 'More'}</span>
        </div>
      </div>
    </section>
  );
}
