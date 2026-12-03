'use client';

import { useEffect, useRef, useState } from 'react';

export function BlurFade({
  children,
  className = '',
  duration = 0.55,
  delay = 0,
  yOffset = 14,
  blur = '8px',
  inView = true,
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(!inView);

  useEffect(() => {
    if (!inView) {
      setVisible(true);
      return undefined;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView]);

  const style = {
    opacity: visible ? 1 : 0,
    transform: visible ? 'translateY(0)' : `translateY(${yOffset}px)`,
    filter: visible ? 'blur(0px)' : `blur(${blur})`,
    transitionProperty: 'opacity, transform, filter',
    transitionDuration: `${duration}s`,
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
    transitionDelay: `${delay}s`,
    willChange: 'opacity, transform, filter',
  };

  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
