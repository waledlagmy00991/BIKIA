'use client';

import FlairButton from '@bikia/ui/FlairButton';
import { logAction } from '@/lib/log';
import styles from './filter.module.css';

export default function FilterClose({ label }) {
  const toggle = () => {
    const input = document.getElementById('filters-toggle');
    const willClose = Boolean(input?.checked);
    input?.click();
    logAction(willClose ? 'listings.filtersClose' : 'listings.filtersOpen');
  };

  return (
    <FlairButton type="button" className={styles.closeFilters} aria-label={label} title={label} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </FlairButton>
  );
}
