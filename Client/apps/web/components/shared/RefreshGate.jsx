'use client';

import { useEffect, useState } from 'react';
import { DATA_REFRESH_EVENT, REFRESH_END_EVENT } from '@/lib/data-refresh';

export default function RefreshGate({ children, fallback = null }) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const start = () => setBusy(true);
    const end = () => setBusy(false);
    window.addEventListener(DATA_REFRESH_EVENT, start);
    window.addEventListener(REFRESH_END_EVENT, end);
    return () => {
      window.removeEventListener(DATA_REFRESH_EVENT, start);
      window.removeEventListener(REFRESH_END_EVENT, end);
    };
  }, []);

  return busy ? fallback : children;
}
