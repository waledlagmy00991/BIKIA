'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ensureAccessToken } from '@/api/client';

export default function RequireAuth({ next = '/', children }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let alive = true;
    ensureAccessToken().then((token) => {
      if (!alive) return;
      if (token) {
        setAllowed(true);
      } else {
        router.replace(`/login?next=${encodeURIComponent(next)}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [next, router]);

  if (!allowed) return null;
  return children;
}
