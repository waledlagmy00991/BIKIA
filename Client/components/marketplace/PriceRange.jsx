'use client';
import { useState } from 'react';
import styles from './Marketplace.module.css';
const num = (v) => Number(v) || 0;
export default function PriceRange({ min, max, minLabel, maxLabel, ceiling, step }) {
  const [lo, setLo] = useState(String(min));
  const [hi, setHi] = useState(String(max));
  const pct = (v) => (ceiling > 0 ? (num(v) / ceiling) * 100 : 0);
  const setMin = (v) => {
    setLo(v);
    if (v !== '' && num(v) > num(hi)) setHi(v);
  };
  const setMax = (v) => {
    setHi(v);
    if (v !== '' && num(v) < num(lo)) setLo(v);
  };
  const limit = (e) => {
    const raw = e.target.value;
    if (raw === '') return '';
    const v = Math.min(Math.max(Math.round(num(raw)), 0), ceiling);
    if (String(v) !== raw) e.target.value = String(v);
    return String(v);
  };

  return (
    <div className={styles.rangeBox}>
      <div className={styles.rangeHead}>
        <label className={styles.rangeSide}>
          {minLabel}
          <input
            className={styles.rangeNum}
            type="number"
            name="minPrice"
            min={0}
            max={ceiling}
            step={1}
            value={lo}
            onChange={(e) => setMin(limit(e))}
          />
        </label>
        <label className={styles.rangeSide}>
          {maxLabel}
          <input
            className={styles.rangeNum}
            type="number"
            name="maxPrice"
            min={0}
            max={ceiling}
            step={1}
            value={hi}
            onChange={(e) => setMax(limit(e))}
          />
        </label>
      </div>

      <div
        className={styles.rangeSlider}
        style={{ '--lo': `${pct(lo)}%`, '--span': `${Math.max(pct(hi) - pct(lo), 0)}%` }}
      >
        <span className={styles.rangeTrack} aria-hidden="true" />
        <span className={styles.rangeFill} aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={ceiling}
          step={step}
          value={num(lo)}
          aria-label={minLabel}
          onChange={(e) => setMin(e.target.value)}
        />
        <input
          type="range"
          min={0}
          max={ceiling}
          step={step}
          value={num(hi)}
          aria-label={maxLabel}
          onChange={(e) => setMax(e.target.value)}
        />
      </div>
    </div>
  );
}