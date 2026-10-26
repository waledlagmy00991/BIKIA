'use client';
import { useEffect, useRef } from 'react';
import styles from './HomeSections.module.css';

/* Scroll-reveal (CSS transition + IntersectionObserver). Visible without JS and for reduced motion;
   with JS, off-screen elements are armed then reveal once, staggered by delay (ms). */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return undefined; // already on screen: leave it
    el.setAttribute('data-armed', '');
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { el.classList.add(styles.in); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`${styles.reveal} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>{children}</Tag>;
}
