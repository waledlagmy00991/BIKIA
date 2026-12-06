'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPreviewListing, uploadPreviewVideo } from '@/api/previews';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import '../../../Dashboard/components/roles/WebsiteAdminDashboard/WebsiteAdminDashboard.css';

export default function PreviewListingDetail({ listingId }) {
  const { t, dir } = usePreferences();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await getPreviewListing(listingId);
      setDetail(res?.data ?? null);
      setError('');
    } catch {
      setError(t('sup.previews.loadError'));
    }
  }, [listingId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const onPick = (event) => {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = '';
    setFile(picked);
    setNotice('');
    setError('');
  };

  const onSendAll = async () => {
    if (!file) return;
    setSending(true);
    setNotice('');
    setError('');
    try {
      const res = await uploadPreviewVideo(listingId, file);
      const count = res?.data?.delivered ?? 0;
      setNotice(t('sup.previews.uploaded').replace('{count}', count));
      setFile(null);
      await load();
    } catch (err) {
      setError(err?.message || t('sup.previews.uploadError'));
    } finally {
      setSending(false);
    }
  };

  if (error && !detail) {
    return (
      <div className="wad-shell" dir={dir}>
        <p className="wad-error" role="alert">{error}</p>
        <Link className="wad-link" href="/dashboard?section=previews">{t('sup.previews.back')}</Link>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="wad-shell" dir={dir}>
        <div className="wad-skeleton"><span /><span /><span /></div>
      </div>
    );
  }

  const { listing, requests } = detail;
  const thumb = listing.media?.[0]?.url;
  const pending = requests.filter((r) => r.paymentStatus === 'PAID' && !r.previewDeliveredAt).length;

  return (
    <div className="wad-shell" dir={dir}>
      <div className="wad-panel">
        <div className="wad-panelHead">
          <div>
            {thumb && <img src={thumb} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }} />}
            <h2 style={{ margin: 0 }}>{listing.title}</h2>
            <div className="wad-muted">
              {listing.company?.name}
              {detail.auction ? ` · ${t('sup.previews.auction')}` : ` · ${t('sup.previews.fixed')}`}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              hidden
              onChange={onPick}
            />
            <button
              type="button"
              className="wad-btn"
              disabled={sending}
              onClick={() => fileRef.current?.click()}
            >
              {t('sup.previews.chooseVideo')}
            </button>
            <button
              type="button"
              className="wad-btn wad-btn-primary"
              disabled={sending || !file || pending === 0}
              onClick={onSendAll}
            >
              {sending
                ? t('sup.previews.uploading')
                : `${t('sup.previews.sendAll')} (${pending})`}
            </button>
            <Link className="wad-link" href="/dashboard?section=previews">{t('sup.previews.back')}</Link>
          </div>
        </div>
        {file && (
          <p className="wad-muted" role="status">
            {t('sup.previews.selectedFile')}: <strong>{file.name}</strong>
          </p>
        )}
        {notice && <p className="wad-muted" role="status" style={{ color: 'var(--tone-good, #4ade80)' }}>{notice}</p>}
        {error && <p className="wad-error" role="alert">{error}</p>}
        <div className="wad-tableWrap">
          <table className="wad-table">
            <thead>
              <tr>
                <th>{t('sup.previews.requester')}</th>
                <th>{t('sup.previews.status')}</th>
                <th>{t('sup.previews.date')}</th>
                <th>{t('sup.previews.video')}</th>
                <th>{t('sup.previews.action')}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div>{r.requester?.name || '—'}</div>
                    <div className="wad-muted">{r.requester?.email}</div>
                  </td>
                  <td>
                    {r.previewDeliveredAt
                      ? t('sup.previews.delivered')
                      : r.paymentStatus === 'PAID'
                        ? t('sup.previews.paidPending')
                        : t('sup.previews.unpaid')}
                  </td>
                  <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td>
                    {r.previewVideoUrl ? (
                      <a className="wad-link" href={r.previewVideoUrl} target="_blank" rel="noreferrer">
                        {t('sup.previews.watch')}
                      </a>
                    ) : '—'}
                  </td>
                  <td>
                    {r.previewDeliveredAt ? (
                      <span className="wad-badge wad-tone-good">{t('sup.previews.sentBadge')}</span>
                    ) : (
                      <span className="wad-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr><td colSpan={5} className="wad-empty">{t('sup.previews.empty')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
