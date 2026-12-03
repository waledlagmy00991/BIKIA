'use client';

import { useEffect, useState } from 'react';
import BikiaLogo from '@/components/brand/BikiaLogo';

export default function BootSplash() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const shownAt = performance.now();
    const timers = [];
    const hide = () => {
      const wait = Math.max(0, 1400 - (performance.now() - shownAt));
      timers.push(setTimeout(() => setDone(true), wait));
    };
    if (document.readyState === 'complete') hide();
    else {
      window.addEventListener('load', hide, { once: true });
      // Fallback in case a slow dev/HMR asset delays window.load
      timers.push(setTimeout(() => setDone(true), 2200));
    }
    return () => {
      window.removeEventListener('load', hide);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (done) return null;
  return (
    <div className="route-load" role="status" aria-label="Loading">
      <BikiaLogo />
    </div>
  );
}
