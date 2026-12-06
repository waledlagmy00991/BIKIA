'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { notifyDataRefresh, notifyDataRefreshEnd, REFRESH_END_EVENT } from '@/lib/data-refresh';
import styles from './RefreshButton.module.css';

const VISIBLE_PATH = /^\/(listings|auctions|dashboard)(\/|$)/;

export default function RefreshButton() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = usePreferences();
  const [isPending, startTransition] = useTransition();
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    if (!isPending) notifyDataRefreshEnd();
  }, [isPending]);

  useEffect(() => {
    const end = () => setSpinning(false);
    window.addEventListener(REFRESH_END_EVENT, end);
    return () => window.removeEventListener(REFRESH_END_EVENT, end);
  }, []);

  const isFavorites =
    pathname?.startsWith('/dashboard') && searchParams?.get('section') === 'favorites';
  const visible = Boolean(pathname && VISIBLE_PATH.test(pathname) && !isFavorites);

  if (!visible) return null;

  const onClick = () => {
    // Client components refetch silently via the event; router.refresh()
    // swaps only the server-rendered data — no full-page skeleton overlay.
    notifyDataRefresh();
    if (pathname === '/listings') {
      // /listings refetches client-side; skipping router.refresh() avoids the
      // route loading.js skeleton flashing the whole page (search + filters).
      setSpinning(true);
      window.setTimeout(() => setSpinning(false), 15000);
      return;
    }
    startTransition(() => router.refresh());
  };

  const label = t('common.refresh');
  return (
    <button
      type="button"
      className={styles.btn}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={isPending || spinning ? styles.spin : undefined}
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
    </button>
  );
}
