"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Reveal from "@/components/home/Reveal";
import DashIcon from "./DashboardIcons";
import { areaPath, niceScale, smoothPath } from "./chart-math";
import { useFormat } from "./format";
import styles from "./Dashboard.module.css";

const HEIGHT = 288;
const MARGIN = { top: 18, right: 18, bottom: 36, left: 56 };
const INSET = 12;
const TICKS = 4;
const MIN_LABEL_GAP = 58;

const SERIES = {
  sales: { labelKey: "bd.sales", money: true },
  purchases: { labelKey: "bd.purchases", money: true },
  orders: { labelKey: "bd.orders", money: false },
};

const METRICS = {
  overview: ["sales", "purchases"],
  sales: ["sales"],
  purchases: ["purchases"],
  orders: ["orders"],
};

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function useWidth(ref) {
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(260, Math.round(entry.contentRect.width))),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

function useInView(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return seen;
}

export default function PerformanceChart({ chart, available }) {
  const { t, lang, money, compact, number, date } = useFormat();
  const [metric, setMetric] = useState("overview");
  const [range, setRange] = useState("monthly");
  const [active, setActive] = useState(null);
  const plotRef = useRef(null);
  const width = useWidth(plotRef);
  const seen = useInView(plotRef);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const token = `${metric}-${range}`;
  const [drawnToken, setDrawnToken] = useState("");
  const drawn = drawnToken === token;

  useEffect(() => {
    if (!seen) return undefined;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setDrawnToken(token));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [seen, token]);

  const points = chart[range];
  const keys = METRICS[metric];
  const count = points.length;

  const model = useMemo(() => {
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    const maxValue = Math.max(
      0,
      ...keys.flatMap((key) => points.map((point) => point[key])),
    );
    const scale = niceScale(maxValue, {
      integers: !keys.some((key) => SERIES[key].money),
      count: TICKS,
    });
    const xAt = (index) =>
      MARGIN.left +
      INSET +
      (plotWidth - INSET * 2) * (count === 1 ? 0.5 : index / (count - 1));
    const yAt = (value) =>
      MARGIN.top + plotHeight - (value / scale.top) * plotHeight;
    const lines = keys.map((key) => {
      const coords = points.map((point, index) => ({
        x: xAt(index),
        y: yAt(point[key]),
      }));
      return {
        key,
        coords,
        line: smoothPath(coords),
        area: areaPath(coords, MARGIN.top + plotHeight),
      };
    });
    return {
      plotWidth,
      plotHeight,
      scale,
      xAt,
      yAt,
      lines,
      hasData: maxValue > 0,
    };
  }, [width, keys, points, count]);

  const label = (point) =>
    range === "monthly"
      ? date(point.at, { month: "short", timeZone: "UTC" })
      : date(point.end, { day: "numeric", month: "short" });

  const longLabel = (point) =>
    range === "monthly"
      ? date(point.at, { month: "long", year: "numeric", timeZone: "UTC" })
      : `${date(Date.parse(point.end) - 6 * 864e5)} – ${date(point.end)}`;

  const labelEvery = Math.max(
    1,
    Math.ceil(
      MIN_LABEL_GAP / ((model.plotWidth - INSET * 2) / Math.max(1, count - 1)),
    ),
  );
  const format = (key, value) =>
    SERIES[key].money
      ? money(value)
      : `${number(value)} ${t("bd.chart.ordersUnit")}`;

  const onMove = (event) => {
    const rect = plotRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    let nearest = 0;
    for (let i = 1; i < count; i += 1) {
      if (Math.abs(model.xAt(i) - x) < Math.abs(model.xAt(nearest) - x))
        nearest = i;
    }
    setActive(nearest);
  };

  const onKey = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    setActive((current) =>
      clamp((current ?? (delta > 0 ? -1 : count)) + delta, 0, count - 1),
    );
  };

  const metricLabel =
    metric === "overview" ? t("bd.chart.overview") : t(SERIES[metric].labelKey);
  const tooltipPoint = active === null ? null : points[active];
  const tooltipLeft =
    active === null ? 0 : clamp(model.xAt(active), 92, width - 92);

  return (
    <Reveal
      as="section"
      className={styles.section}
      aria-labelledby="bd-chart-title"
    >
      <div className={styles.sectionHead}>
        <div>
          <h2 id="bd-chart-title" className={styles.sectionTitle}>
            {t("bd.chart.title")}
          </h2>
          <p className={styles.sectionSub}>{t("bd.chart.sub")}</p>
        </div>
        {available && (
          <div className={styles.controls}>
            <div
              className={styles.segment}
              role="group"
              aria-label={t("bd.chart.metric")}
            >
              {Object.keys(METRICS).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.segBtn}
                  aria-pressed={metric === key}
                  onClick={() => setMetric(key)}
                >
                  {key === "overview"
                    ? t("bd.chart.overview")
                    : t(SERIES[key].labelKey)}
                </button>
              ))}
            </div>
            <div
              className={styles.segment}
              role="group"
              aria-label={t("bd.chart.range")}
            >
              {["monthly", "weekly"].map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.segBtn}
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

      {!available ? (
        <p className={styles.chartNote}>
          <DashIcon name="chart" size={18} />
          {t("bd.chart.unavailable")}
        </p>
      ) : (
        <>
          <div
            ref={plotRef}
            dir="ltr"
            className={`${styles.plot} ${drawn ? styles.drawn : ""}`}
            tabIndex={0}
            role="group"
            aria-label={t("bd.chart.aria").replace("{metric}", metricLabel)}
            onPointerMove={onMove}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
            onKeyDown={onKey}
          >
            <svg
              width={width}
              height={HEIGHT}
              viewBox={`0 0 ${width} ${HEIGHT}`}
              aria-hidden="true"
            >
              <defs>
                {keys.map((key) => (
                  <linearGradient
                    key={key}
                    id={`${uid}-${key}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={`var(--c-${key})`}
                      stopOpacity="0.28"
                    />
                    <stop
                      offset="100%"
                      stopColor={`var(--c-${key})`}
                      stopOpacity="0"
                    />
                  </linearGradient>
                ))}
              </defs>

              {Array.from({ length: TICKS + 1 }, (_, index) => {
                const value = model.scale.step * index;
                const y = model.yAt(value);
                return (
                  <g key={index}>
                    <line
                      className={styles.grid}
                      x1={MARGIN.left}
                      x2={width - MARGIN.right}
                      y1={y}
                      y2={y}
                    />
                    <text
                      className={styles.axis}
                      x={MARGIN.left - 10}
                      y={y + 4}
                      textAnchor="end"
                    >
                      {compact(value)}
                    </text>
                  </g>
                );
              })}

              {points.map((point, index) =>
                index % labelEvery === 0 || index === count - 1 ? (
                  <text
                    key={point.at}
                    className={styles.axis}
                    x={model.xAt(index)}
                    y={HEIGHT - 12}
                    textAnchor="middle"
                  >
                    {label(point)}
                  </text>
                ) : null,
              )}

              {model.hasData && (
                <g key={token} className={styles.series}>
                  {model.lines.map((entry) => (
                    <g
                      key={entry.key}
                      style={{ "--series": `var(--c-${entry.key})` }}
                    >
                      <path
                        className={styles.area}
                        d={entry.area}
                        fill={`url(#${uid}-${entry.key})`}
                      />
                      <path
                        className={styles.line}
                        d={entry.line}
                        pathLength="1"
                      />
                      {entry.coords.map((coord, index) => (
                        <circle
                          key={index}
                          className={styles.dot}
                          cx={coord.x}
                          cy={coord.y}
                          r="3.5"
                          style={{ "--i": index }}
                        />
                      ))}
                    </g>
                  ))}
                </g>
              )}

              {model.hasData && active !== null && (
                <g className={styles.hover}>
                  <line
                    x1={model.xAt(active)}
                    x2={model.xAt(active)}
                    y1={MARGIN.top}
                    y2={HEIGHT - MARGIN.bottom}
                  />
                  {model.lines.map((entry) => (
                    <circle
                      key={entry.key}
                      cx={entry.coords[active].x}
                      cy={entry.coords[active].y}
                      r="6"
                      style={{ "--series": `var(--c-${entry.key})` }}
                    />
                  ))}
                </g>
              )}
            </svg>

            {model.hasData && tooltipPoint && (
              <div
                className={styles.tooltip}
                style={{ insetInlineStart: tooltipLeft }}
                role="status"
              >
                <strong>{longLabel(tooltipPoint)}</strong>
                {keys.map((key) => (
                  <span key={key} className={styles.tipRow}>
                    <i
                      style={{ background: `var(--c-${key})` }}
                      aria-hidden="true"
                    />
                    {t(SERIES[key].labelKey)}
                    <b>{format(key, tooltipPoint[key])}</b>
                  </span>
                ))}
              </div>
            )}

            {!model.hasData && (
              <div
                className={styles.chartEmpty}
                dir={lang === "ar" ? "rtl" : "ltr"}
              >
                <DashIcon name="chart" size={22} />
                <strong>{t("bd.chart.empty")}</strong>
                <span>{t("bd.chart.emptyText")}</span>
              </div>
            )}
          </div>

          <ul className={styles.legend}>
            {keys.map((key) => (
              <li key={key}>
                <i
                  style={{ background: `var(--c-${key})` }}
                  aria-hidden="true"
                />
                {t(SERIES[key].labelKey)}
              </li>
            ))}
          </ul>

          <table className={styles.srOnly}>
            <caption>{metricLabel}</caption>
            <thead>
              <tr>
                <th scope="col">{t("bd.chart.range")}</th>
                {keys.map((key) => (
                  <th key={key} scope="col">
                    {t(SERIES[key].labelKey)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.at}>
                  <th scope="row">{longLabel(point)}</th>
                  {keys.map((key) => (
                    <td key={key}>{format(key, point[key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Reveal>
  );
}
