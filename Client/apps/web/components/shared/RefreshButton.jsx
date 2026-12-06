'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { notifyDataRefresh } from '@/lib/data-refresh';
import ListingDetailSkeleton from '@/components/marketplace/listings/details/ListingDetailSkeleton';
import ListingsPageSkeleton from '@/components/marketplace/listings/ListingsPageSkeleton';
import AuctionDetailSkeleton from '@/components/marketplace/auctions/details/AuctionDetailSkeleton';
import AuctionsPageSkeleton from '@/components/marketplace/auctions/AuctionsPageSkeleton';
import { CardsSkeleton, ListSkeleton, ChatSkeleton } from '@/components/shared/Skeletons';
import styles from './RefreshButton.module.css';

const VISIBLE_PATH = /^\/(listings|auctions|dashboard)(\/|$)/;
const MIN_OVERLAY_MS = 900;
const MAX_OVERLAY_MS = 15000;

function SkelCards({ count, grid = false }) {
  return (
    <ul className={`db-skelGrid${grid ? ' db-skelGridCols' : ''}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className={grid ? '' : 'db-skelCard'}>
          {grid ? (
            <>
              <span className="db-skel db-skelMedia" />
              <span className="db-skel db-skelLine db-skelLineW90" />
              <span className="db-skel db-skelLine db-skelLineW45" />
            </>
          ) : (
            <>
              <span className="db-skel db-skelThumb" />
              <span>
                <span className="db-skel db-skelLine db-skelLineW70" />
                <span className="db-skel db-skelLine db-skelLineW45" />
              </span>
              <span className="db-skel db-skelLine db-skelLineW64" />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function DashboardRefreshSkeleton() {
  return (
    <div className="db-page">
      <div className="db-shell">
        <aside className="db-rail">
          <div className="db-dock">
            <nav className="db-nav" aria-hidden="true">
              <ul className="db-list">
                {Array.from({ length: 9 }).map((_, index) => (
                  <li key={index}>
                    <span className={styles.skNavItem}>
                      <span className={`db-skel ${styles.skNavIcon}`} />
                    </span>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </aside>
        <div className="db-main">
          <div className="db-root">
            <header className="db-header">
              <div className="db-titleRow">
                <span className="db-skel db-skelLine db-skelLineW120" />
              </div>
            </header>
            <section className="db-statGrid" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="db-stat">
                  <div className="db-statTop">
                    <span className={`db-skel ${styles.skStatIcon}`} />
                    <span className="db-skel db-skelLine db-skelLineW45" />
                  </div>
                  <span className="db-skel db-skelLine db-skelLineW64" />
                  <span className="db-skel db-skelLine db-skelLineW70" />
                </div>
              ))}
            </section>
            <section className="db-section" aria-hidden="true">
              <div className="db-sectionHead">
                <span className="db-skel db-skelLine db-skelLineW90" />
              </div>
              <span className={`db-skel ${styles.skChart}`} />
            </section>
            <section className="db-twoCol" aria-hidden="true">
              <div className="db-section">
                <div className="db-sectionHead">
                  <span className="db-skel db-skelLine db-skelLineW70" />
                </div>
                <SkelCards count={4} />
              </div>
              <div className="db-section">
                <div className="db-sectionHead">
                  <span className="db-skel db-skelLine db-skelLineW70" />
                </div>
                <SkelCards count={4} />
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

function overlaySkeleton(pathname) {
  if (pathname.startsWith('/listings/')) return <ListingDetailSkeleton />;
  if (pathname.startsWith('/listings')) return <ListingsPageSkeleton />;
  if (pathname.startsWith('/auctions/')) return <AuctionDetailSkeleton />;
  if (pathname.startsWith('/auctions')) return <AuctionsPageSkeleton />;
  if (pathname.startsWith('/dashboard/chats/') || pathname.startsWith('/dashboard/support/')) {
    return <ChatSkeleton />;
  }
  if (/^\/dashboard\/(chats|purchases|requests|support|wallet|stats)(\/|$)/.test(pathname)) {
    return <ListSkeleton />;
  }
  if (pathname.startsWith('/dashboard')) return <DashboardRefreshSkeleton />;
  return <CardsSkeleton />;
}

export default function RefreshButton() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = usePreferences();
  const [isPending, startTransition] = useTransition();
  const [overlay, setOverlay] = useState(false);
  const hideTimer = useRef(null);

  const isFavorites =
    pathname?.startsWith('/dashboard') && searchParams?.get('section') === 'favorites';
  const visible = Boolean(pathname && VISIBLE_PATH.test(pathname) && !isFavorites);

  useEffect(() => {
    if (!overlay || isPending) return undefined;
    hideTimer.current = setTimeout(() => setOverlay(false), MIN_OVERLAY_MS);
    return () => clearTimeout(hideTimer.current);
  }, [overlay, isPending]);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  if (!visible) return null;

  const onClick = () => {
    notifyDataRefresh();
    setOverlay(true);
    startTransition(() => router.refresh());
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setOverlay(false), MAX_OVERLAY_MS);
  };

  const busy = overlay || isPending;
  const label = t('common.refresh');
  const skeleton = overlay ? overlaySkeleton(pathname) : null;
  return (
    <>
      {skeleton && (
        <div className={styles.overlay} role="status" aria-label={label}>
          {skeleton}
        </div>
      )}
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
          className={busy ? styles.spin : undefined}
        >
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      </button>
    </>
  );
}
