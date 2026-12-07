'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createTranslator } from '@bikia/i18n/dictionaries';
import { listInterestRequests, reviewInterestRequest } from '../../../../web/api/support';
import Badge from '../../shared/sections/Orders/components/Badge';
import { Toast } from '../../shared/sections/Orders/components/Feedback';
import './support.css';

const FILTERS = ['all', 'PENDING', 'APPROVED', 'REJECTED'];
const PAGE_SIZE = 20;

function statusTone(status) {
  if (status === 'PENDING') return 'warn';
  if (status === 'APPROVED') return 'ok';
  if (status === 'REJECTED') return 'err';
  return 'muted';
}

export default function SupportInterests({ t, language = 'en' }) {
  const { s, date, dir } = useMemo(() => createTranslator(language, 'sup'), [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };

  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  const load = useCallback(async (status, pageNum) => {
    setLoading(true);
    setError('');
    try {
      const res = await listInterestRequests({
        status: status === 'all' ? undefined : status,
        page: pageNum,
        limit: PAGE_SIZE,
      });
      setItems(Array.isArray(res?.data?.items) ? res.data.items : []);
      setTotal(Number(res?.data?.total ?? 0));
    } catch {
      setItems([]);
      setTotal(0);
      setError(s('int.error'));
    } finally {
      setLoading(false);
    }
  }, [s]);

  useEffect(() => {
    load(filter, page);
  }, [filter, page, load]);

  const review = async (item, action) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      await reviewInterestRequest(item.id, {
        action,
        reviewNote: notes[item.id] ?? '',
      });
      say(action === 'approve' ? s('int.approvedMsg') : s('int.rejectedMsg'), 'success');
      await load(filter, page);
    } catch {
      say(s('int.error'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="sup-tickets" dir={dir}>
      <div className="sup-tk-tabs" role="tablist">
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={`sup-tk-tab${filter === value ? ' sup-tk-tabOn' : ''}`}
            onClick={() => { setFilter(value); setPage(1); }}
          >
            {value === 'all' ? s('int.filterAll') : s(`int.filter${value === 'PENDING' ? 'Pending' : value === 'APPROVED' ? 'Approved' : 'Rejected'}`)}
          </button>
        ))}
      </div>

      {error && <p className="sup-muted" role="alert">{error}</p>}

      {loading ? (
        <p className="sup-muted">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <div className="sup-empty">
          <strong>{s('int.title')}</strong>
          <span>{s('int.empty')}</span>
        </div>
      ) : (
        <ul className="sup-ticketTable">
          {items.map((item) => (
            <li key={item.id}>
              <div className="sup-ticketRow">
                <div className="sup-ticketMain">
                  <strong>{item.category?.name ?? item.name}</strong>
                  <small>
                    {item.user?.name || item.user?.email || '—'} · {fmtDate(item.createdAt)}
                    {item.reviewedBy?.name ? ` · ${s('int.reviewedBy')} ${item.reviewedBy.name}` : ''}
                  </small>
                  {item.status === 'PENDING' && (
                    <small className="sup-muted">{s('int.becomesCategory')}</small>
                  )}
                  {item.reviewNote && <small className="sup-muted">{item.reviewNote}</small>}
                </div>
                <div className="sup-ticketSide">
                  <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                </div>
                {item.status === 'PENDING' && (
                  <div className="sup-tk-controls">
                    <input
                      type="text"
                      className="sup-tk-search"
                      placeholder={s('int.notePlaceholder')}
                      value={notes[item.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="sup-btn sup-btnPrimary"
                      disabled={busyId === item.id}
                      onClick={() => review(item, 'approve')}
                    >
                      {s('int.approve')}
                    </button>
                    <button
                      type="button"
                      className="sup-btn"
                      disabled={busyId === item.id}
                      onClick={() => review(item, 'reject')}
                    >
                      {s('int.reject')}
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="sup-tk-pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>‹</button>
          <span>{page} / {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>›</button>
        </div>
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
