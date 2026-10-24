'use client';
import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';

/** A number that counts up once when it scrolls into view. The final value is the server-rendered default (and what
 *  reduced-motion visitors see). Numbers follow the language: Western digits for English, Arabic-Indic for Arabic. */
export default function CountUp({ value, unit, duration = 1600 }) {
  const { lang } = usePreferences();
  const ref = useRef(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined;
    setShown(0);
    let raf = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        setShown(Math.round(value * (1 - Math.pow(1 - p, 3)))); // ease-out
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration]);
  const text = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(shown);
  return <strong ref={ref}>{text}{unit && <span>{unit}</span>}</strong>;
}
