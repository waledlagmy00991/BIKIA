'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getAccessToken } from '@/api/client';

export default function RequireAuth({ next = '/', children }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (getAccessToken()) {
      setAllowed(true);
    } else {
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [next, router]);

  if (!allowed) return null;
  return children;
}
