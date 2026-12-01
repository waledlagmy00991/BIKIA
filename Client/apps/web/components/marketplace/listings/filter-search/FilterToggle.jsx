'use client';

import FlairButton from '@bikia/ui/FlairButton';
import styles from './filter.module.css';

export default function FilterToggle({ label }) {
  return (
    <FlairButton type="button" className={styles.toggleBtn} onClick={() => document.getElementById('filters-toggle')?.click()}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 5h18l-7 8v5l-4 2v-7z" />
      </svg>
      {label}
    </FlairButton>
  );
}
