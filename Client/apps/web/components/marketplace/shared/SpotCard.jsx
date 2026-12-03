'use client';

import { useCallback, useRef } from 'react';
import styles from './spotcard.module.css';

export default function SpotCard({ as: Tag = 'div', className = '', innerClassName = '', children, ...rest }) {
  const ref = useRef(null);

  const track = useCallback((event) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }, []);

  const reset = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--mx', '-999px');
    el.style.setProperty('--my', '-999px');
  }, []);

  return (
    <Tag ref={ref} className={`${styles.spotCard} ${className}`} onPointerMove={track} onPointerLeave={reset} {...rest}>
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.inner + (innerClassName ? ` ${innerClassName}` : '')}>{children}</div>
    </Tag>
  );
}
