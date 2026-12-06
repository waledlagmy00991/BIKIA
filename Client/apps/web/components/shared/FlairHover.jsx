'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './FlairHover.module.css';

const SELECTOR = 'button:not(:disabled):not([class*="FlairButton"])';

export default function FlairHover() {
  const flairRef = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const flair = flairRef.current;
    if (!flair) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let active = null;
    let raf = 0;
    let pending = null;
    let lastPoint = null;

    const place = (btn, clientX, clientY) => {
      const rect = btn.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return false;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      flair.style.left = `${rect.left}px`;
      flair.style.top = `${rect.top}px`;
      flair.style.width = `${rect.width}px`;
      flair.style.height = `${rect.height}px`;
      flair.style.borderRadius = getComputedStyle(btn).borderRadius;
      flair.style.transformOrigin = `${x}px ${y}px`;
      flair.style.setProperty('--flair-x', `${((x / rect.width) * 100).toFixed(1)}%`);
      flair.style.setProperty('--flair-y', `${((y / rect.height) * 100).toFixed(1)}%`);
      return true;
    };

    const hide = () => {
      active = null;
      lastPoint = null;
      flair.classList.remove(styles.flairVisible);
    };

    const show = (btn, clientX, clientY) => {
      if (!place(btn, clientX, clientY)) return hide();
      active = btn;
      lastPoint = { clientX, clientY };
      flair.classList.add(styles.flairVisible);
    };

    const onMove = (event) => {
      pending = event;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const evt = pending;
        pending = null;
        if (!evt) return;
        const btn = evt.target?.closest?.(SELECTOR);
        if (btn) show(btn, evt.clientX, evt.clientY);
        else if (active) hide();
      });
    };

    const onScrollOrResize = () => {
      if (!active || !lastPoint) return;
      if (!active.isConnected) return hide();
      place(active, lastPoint.clientX, lastPoint.clientY);
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onMove, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onMove);
      window.removeEventListener('scroll', onScrollOrResize, { capture: true });
      window.removeEventListener('resize', onScrollOrResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div ref={flairRef} className={styles.flair} aria-hidden="true" />,
    document.body,
  );
}
