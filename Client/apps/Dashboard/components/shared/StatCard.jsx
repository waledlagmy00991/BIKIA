/*
 * From Uiverse.io by Gidarx - https://uiverse.io/Gidarx/clever-panther-6
 * MIT License, Copyright (c) Gidarx (Gidarx)
 */
'use client';

import { useId } from 'react';

const TONE_ACCENTS = {
  green: '#8fe05e',
  teal: '#3fd4b4',
  gold: '#e3b341',
  indigo: '#7c8cf8',
  rose: '#e57ca8',
  red: '#f06e6e',
  violet: '#a688fa',
  orange: '#ef8b42',
  amber: '#d9a84e',
  cyan: '#48cae4',
  blue: '#6ba7e8',
};

const DEFAULT_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    strokeWidth="1.6"
    stroke="currentColor"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" />
    <path d="M9 8m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" />
    <path d="M15 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" />
    <path d="M4 20l14 0" />
  </svg>
);

function buildSparkline(series) {
  const values = Array.isArray(series)
    ? series.map((item) => Number(item)).filter((item) => Number.isFinite(item))
    : [];

  if (values.length < 2) {
    return {
      linePath: '',
      areaPath: '',
      endX: 300,
      endY: 84,
      hasTrend: false,
    };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const hasTrend = span > 0;
  const coords = values.map((val, index) => {
    const x = (index / (values.length - 1)) * 300;
    const y = span === 0 ? 84 : 84 - ((val - min) / span) * 62;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const last = coords[coords.length - 1];
  const linePath = hasTrend ? buildLine(coords) : `M${coords[0].x},84 L${last.x},84`;
  const areaPath = hasTrend
    ? `M0,100 L${coords[0].x},${coords[0].y}${linePath.slice(`M${coords[0].x},${coords[0].y}`.length)} L${last.x},100 Z`
    : '';

  return { linePath, areaPath, endX: last.x, endY: last.y, hasTrend };
}

function buildLine(coords) {
  let linePath = `M${coords[0].x},${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const curr = coords[i];
    const next = coords[i + 1];
    const cx = Number(((curr.x + next.x) / 2).toFixed(2));
    linePath += ` C${cx},${curr.y} ${cx},${next.y} ${next.x},${next.y}`;
  }
  return linePath;
}

export default function StatCard({
  title,
  label,
  subtitle,
  scope,
  icon,
  tone,
  value,
  primaryLabel,
  primaryValue,
  primaryDelta,
  primaryTone = 'positive',
  secondaryLabel,
  secondaryValue,
  secondaryDelta,
  secondaryTone = 'neutral',
  series,
  available = true,
  unavailableText = '—',
  active = false,
  onClick,
  ariaLabel,
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const accentColor = TONE_ACCENTS[tone];
  const styleVars = accentColor ? { '--stat-accent': accentColor } : undefined;
  const heading = title ?? label ?? '';
  const sub = subtitle ?? scope ?? '';
  const mainLabel = primaryLabel ?? label ?? '';
  const mainValue = available ? (primaryValue ?? value ?? '—') : unavailableText;
  const hasSecondary = secondaryLabel != null || secondaryValue != null;
  const { linePath, areaPath, endX, endY, hasTrend } = buildSparkline(available ? series : []);

  return (
    <button
      type="button"
      className={`bikia-stat-card${active ? ' bikia-stat-card-active' : ''}`}
      style={styleVars}
      onClick={onClick}
      aria-expanded={onClick ? active : undefined}
      aria-label={ariaLabel ?? (heading ? String(heading) : undefined)}
    >
      <div className="bikia-stat-glow" aria-hidden="true" />

      <div className="bikia-stat-inner">
        <div className="bikia-stat-head">
          <div className="bikia-stat-headMain">
            <div className="bikia-stat-iconBox" aria-hidden="true">
              {icon ?? DEFAULT_ICON}
            </div>
            <div className="bikia-stat-titles">
              <p className="bikia-stat-title">{heading}</p>
              {sub && <p className="bikia-stat-sub">{sub}</p>}
            </div>
          </div>
          {scope && title && <span className="bikia-stat-badge">{scope}</span>}
        </div>

        <div className={`bikia-stat-metrics${hasSecondary ? '' : ' bikia-stat-metrics-single'}`}>
          <div className="bikia-stat-col">
            {mainLabel && <p className="bikia-stat-metricLabel">{mainLabel}</p>}
            <p className="bikia-stat-metricValue">{mainValue}</p>
            {available && primaryDelta != null && primaryDelta !== '' && (
              <p className="bikia-stat-delta" data-tone={primaryTone}>
                {primaryDelta}
              </p>
            )}
          </div>

          {hasSecondary && (
            <div className="bikia-stat-col bikia-stat-colEnd">
              {secondaryLabel && <p className="bikia-stat-metricLabel">{secondaryLabel}</p>}
              <p className="bikia-stat-metricValue">{available ? (secondaryValue ?? '—') : unavailableText}</p>
              {available && secondaryDelta != null && secondaryDelta !== '' && (
                <p className="bikia-stat-delta" data-tone={secondaryTone}>
                  {secondaryDelta}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="bikia-stat-spark" aria-hidden="true">
          <svg className="bikia-stat-svg" viewBox="0 0 300 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id={`bikia-grad-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--stat-accent)" stopOpacity="0.2" />
                <stop offset="100%" stopColor="var(--stat-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {linePath && <path d={linePath} fill="none" stroke="var(--stat-accent)" strokeWidth="2" />}
            {areaPath && <path d={areaPath} fill={`url(#bikia-grad-${gradientId})`} />}
          </svg>
          {hasTrend && (
            <div className="bikia-stat-dotWrap" style={{ left: `${(endX / 300) * 100}%`, top: `${endY}%` }}>
              <span className="bikia-stat-dotPulse" />
              <span className="bikia-stat-dot" />
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
