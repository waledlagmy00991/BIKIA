'use client';

import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { parseFilters } from '@bikia/catalog/listings';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getSessionUser } from '@/lib/auth/client';
import ListingsExplorer from '@/components/marketplace/listings/ListingsExplorer';
import ListingsPageSkeleton from '@/components/marketplace/listings/ListingsPageSkeleton';
import styles from '@/components/marketplace/listings/listings.module.css';

function getViewerIds() {
  const user = getSessionUser();
  return {
    userId: user?.userId != null ? String(user.userId) : user?.sub != null ? String(user.sub) : null,
    companyId: user?.companyId != null ? String(user.companyId) : null,
  };
}

function ListingsBrowser() {
  const searchParams = useSearchParams();
  const { lang } = usePreferences();
  const query = searchParams.toString();
  const params = useMemo(() => Object.fromEntries(new URLSearchParams(query)), [query]);
  const initialFilters = useMemo(() => parseFilters(params, Number.MAX_SAFE_INTEGER), [params]);
  const viewer = useMemo(getViewerIds, []);

  return (
    <main className={`${styles.page} ${styles.pageFlush}`}>
      <ListingsExplorer
        key={query}
        initialResults={[]}
        initialFilters={initialFilters}
        ceiling={0}
        options={null}
        viewer={viewer}
        locale={lang}
      />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<ListingsPageSkeleton />}>
      <ListingsBrowser />
    </Suspense>
  );
}
