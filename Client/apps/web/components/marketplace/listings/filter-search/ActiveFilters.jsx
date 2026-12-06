'use client';

import styles from './filter.module.css';

export default function ActiveFilters({ items = [], label }) {
  return (
    <ul className={styles.activeRow} aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          <button type="button" className={styles.activeFilter} onClick={item.onClear}>
            {item.label}
            <span aria-hidden="true">أ—</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
