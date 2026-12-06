'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getPreviewRequests } from '@/api/previews';
import FlairButton from '@bikia/ui/FlairButton';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import '../../../Dashboard/components/roles/WebsiteAdminDashboard/WebsiteAdminDashboard.css';
import styles from './PreviewRequests.module.css';

const FILTERS = ['all', 'listing', 'auction'];

export default function PreviewRequests() {
  const { t, dir } = usePreferences();
  const [groups, setGroups] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await getPreviewRequests();
      setGroups(res?.data ?? []);
      setError('');
    } catch {
      setError(t('sup.previews.loadError'));
    }
  }, [t]);

  useEffect(() => {
    load();
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [load]);

  if (error && !groups) {
    return <p className="wad-error" role="alert">{error}</p>;
  }
  if (!groups) {
    return (
      <div className="wad-skeleton">
        <span /><span /><span />
      </div>
    );
  }

  const visible = groups.filter((group) =>
    filter === 'all' ? true : filter === 'auction' ? Boolean(group.auction) : !group.auction
  );

  return (
    <div className="wad-shell" dir={dir}>
      {error && <p className="wad-error" role="alert">{error}</p>}
      <div className={styles.filters} role="tablist" aria-label={t('sup.previews.filterAll')}>
        {FILTERS.map((value) => (
          <FlairButton
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={`${styles.filterBtn}${filter === value ? ` ${styles.filterBtnActive}` : ''}`}
            onClick={() => setFilter(value)}
          >
            {t(`sup.previews.filter.${value}`)}
          </FlairButton>
        ))}
      </div>
      {groups.length === 0 && <p className="wad-empty">{t('sup.previews.empty')}</p>}
      {groups.length > 0 && visible.length === 0 && (
        <p className="wad-empty">{t('sup.previews.emptyFilter')}</p>
      )}
      {visible.length > 0 && (
      <div className="wad-tableWrap">
        <table className="wad-table">
          <thead>
            <tr>
              <th>{t('sup.previews.listing')}</th>
              <th>{t('sup.previews.company')}</th>
              <th>{t('sup.previews.type')}</th>
              <th>{t('sup.previews.requesters')}</th>
              <th>{t('sup.previews.pending')}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((group) => {
              const listing = group.listing;
              const pending = group.requests.filter(
                (r) => r.paymentStatus === 'PAID' && !r.previewDeliveredAt
              ).length;
              return (
                <tr key={listing.id}>
                  <td>
                    <Link className="wad-link" href={`/dashboard/previews/${listing.id}`}>
                      {listing.title}
                    </Link>
                  </td>
                  <td className="wad-muted">{listing.company?.name || '—'}</td>
                  <td>{group.auction ? t('sup.previews.auction') : t('sup.previews.fixed')}</td>
                  <td>
                    <span className="wad-badge">{group.requests.length}</span>
                  </td>
                  <td>
                    <span className={`wad-badge ${pending > 0 ? 'wad-tone-warn' : 'wad-tone-good'}`}>
                      {pending}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
