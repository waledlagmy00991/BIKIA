'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createTranslator } from '@bikia/i18n/dictionaries';
import {
  addTicketInternalNote,
  assignTicket,
  getSupportTicket,
  listSupportTeam,
  listSupportTickets,
  replySupportTicket,
  updateTicketStatus,
} from '../../../../web/api/support';
import Badge from '../../shared/sections/Orders/components/Badge';
import { Modal, Toast } from '../../shared/sections/Orders/components/Feedback';
import { SupDetailSkeleton, SupRowsSkeleton } from './SupportSkeletons';
import './support.css';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_USER', 'RESOLVED', 'CLOSED'];
const PAGE_SIZE = 20;

function statusTone(status) {
  if (status === 'OPEN') return 'warn';
  if (status === 'IN_PROGRESS') return 'info';
  if (status === 'WAITING_FOR_USER') return 'neutral';
  if (status === 'RESOLVED') return 'ok';
  return 'muted';
}

export default function SupportTickets({ t, language = 'en', focusTicket, onFocusHandled }) {
  const { s, date, dir } = useMemo(() => createTranslator(language, 'sup'), [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };

  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [selectedMeta, setSelectedMeta] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [team, setTeam] = useState([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [internalReply, setInternalReply] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  const loadTickets = useCallback(async (status, pageNum) => {
    setLoading(true);
    setError('');
    try {
      const res = await listSupportTickets({
        status: status === 'all' ? undefined : status,
        page: pageNum,
        limit: PAGE_SIZE,
      });
      setTickets(Array.isArray(res?.data?.items) ? res.data.items : []);
      setTotal(Number(res?.data?.total ?? 0));
    } catch {
      setTickets([]);
      setTotal(0);
      setError(s('tk.error'));
    } finally {
      setLoading(false);
    }
  }, [s]);

  useEffect(() => {
    loadTickets(tab, page);
  }, [tab, page, loadTickets]);

  useEffect(() => {
    const onRefresh = () => {
      void loadTickets(tab, page);
    };
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [tab, page, loadTickets]);

  useEffect(() => {
    listSupportTeam()
      .then((res) => setTeam(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setTeam([]));
  }, []);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getSupportTicket(id);
      setDetail(res?.data ?? null);
    } catch {
      setDetail(null);
      setDetailError(s('tk.error'));
    } finally {
      setDetailLoading(false);
    }
  }, [s]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    if (focusTicket?.id) {
      setSelectedMeta(focusTicket);
      setSelectedId(focusTicket.id);
      onFocusHandled?.();
    }
  }, [focusTicket, onFocusHandled]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((ticket) =>
      [ticket.subject, ticket.user?.name, ticket.user?.email, ticket.assignedTo?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [tickets, query]);

  const ticket = detail
    ? { ...selectedMeta, ...detail, user: detail.user ?? selectedMeta?.user }
    : selectedMeta;
  const messages = Array.isArray(ticket?.messages) ? ticket.messages : [];
  const closed = ticket?.status === 'CLOSED';
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const refresh = useCallback(() => {
    loadTickets(tab, page);
    if (selectedId) loadDetail(selectedId);
  }, [tab, page, selectedId, loadTickets, loadDetail]);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      if (okText) say(okText);
      refresh();
    } catch (err) {
      say(err?.message || s('tk.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendReply = () => {
    const message = replyDraft.trim();
    if (!message || !selectedId) return;
    if (internalReply) {
      run(async () => {
        await addTicketInternalNote(selectedId, message);
        setReplyDraft('');
      }, s('tk.updated'));
      return;
    }
    run(async () => {
      await replySupportTicket(selectedId, message);
      setReplyDraft('');
    }, s('tk.updated'));
  };

  const changeStatus = (status) => {
    if (!selectedId || status === ticket?.status) return;
    run(() => updateTicketStatus(selectedId, status), s('tk.updated'));
  };

  const changeAssignee = (assigneeId) => {
    if (!selectedId) return;
    run(() => assignTicket(selectedId, assigneeId), s('tk.updated'));
  };

  const closeDetail = () => {
    setSelectedId(null);
    setSelectedMeta(null);
    setDetail(null);
    setReplyDraft('');
    setInternalReply(false);
  };

  const selectTicket = (item) => {
    setSelectedMeta(item);
    setSelectedId(item.id);
  };

  return (
    <div className="sup-tickets" dir={dir}>
      <section className="seller-panel sup-tk-panel" aria-label={s('nav.tickets')}>
        <div className="sup-tk-tabs" role="tablist">
          {['all', ...STATUSES].map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={tab === status}
              className={`sup-tk-tab ${tab === status ? 'sup-tk-tabOn' : ''}`}
              onClick={() => {
                setTab(status);
                setPage(1);
              }}
            >
              {status === 'all' ? s('tk.tab.all') : s(`st.${status}`)}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="sup-tk-search"
          placeholder={s('tk.search')}
          aria-label={s('tk.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        {loading ? (
          <SupRowsSkeleton count={8} />
        ) : error ? (
          <p className="sup-muted">{error}</p>
        ) : visible.length === 0 ? (
          <div className="sup-empty">
            <strong>{s('tk.empty')}</strong>
            <span>{s('tk.emptyDesc')}</span>
          </div>
        ) : (
          <ul className="sup-ticketTable">
            {visible.map((item) => (
              <li key={item.id}>
                <button type="button" className="sup-ticketRow" onClick={() => selectTicket(item)}>
                  <span className="sup-ticketMain">
                    <strong>{item.subject}</strong>
                    <small>
                      {item.user?.name ?? item.user?.email ?? '—'} · {fmtDate(item.createdAt)}
                    </small>
                  </span>
                  <span className="sup-ticketSide">
                    <Badge tone={statusTone(item.status)}>{s(`st.${item.status}`)}</Badge>
                    <small className="sup-ticketAssignee">
                      {item.assignedTo?.name ?? s('tk.unassigned')}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {pageCount > 1 && (
          <div className="sup-tk-pager">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              ‹
            </button>
            <span>
              {page} / {pageCount}
            </span>
            <button type="button" disabled={page >= pageCount || loading} onClick={() => setPage((p) => p + 1)}>
              ›
            </button>
          </div>
        )}
      </section>

      {selectedId && (
        <Modal
          title={ticket?.subject ?? s('tk.messages')}
          onClose={closeDetail}
          closeLabel={t('dash.common.close')}
          wide
        >
          {detailLoading && !ticket ? (
            <SupDetailSkeleton />
          ) : detailError && !ticket ? (
            <div className="sup-empty">
              <strong>{s('tk.error')}</strong>
              <button type="button" className="sup-btn" onClick={() => loadDetail(selectedId)}>
                {s('tk.retry')}
              </button>
            </div>
          ) : ticket ? (
            <div className="sup-tk-detailBody">
              <div className="sup-tk-head">
                <div>
                  <h2>{ticket.subject}</h2>
                  <p className="sup-muted">
                    {ticket.user?.name ?? '—'}
                    {ticket.user?.email ? ` · ${ticket.user.email}` : ''} · {fmtDate(ticket.createdAt)}
                  </p>
                </div>
                <Badge tone={statusTone(ticket.status)}>{s(`st.${ticket.status}`)}</Badge>
              </div>

              <div className="sup-tk-controls">
                <label className="sup-field">
                  <span>{s('tk.status')}</span>
                  <select value={ticket.status} disabled={busy} onChange={(e) => changeStatus(e.target.value)}>
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {s(`st.${status}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sup-field">
                  <span>{s('tk.assign')}</span>
                  <select
                    value={ticket.assignedToId ?? ticket.assignedTo?.id ?? ''}
                    disabled={busy}
                    onChange={(e) => changeAssignee(e.target.value)}
                  >
                    <option value="">{s('tk.noAssignee')}</option>
                    {team.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {ticket.description && <p className="sup-tk-desc">{ticket.description}</p>}

              <div className="sup-tk-messages" role="log" aria-live="polite">
                {messages.length === 0 ? (
                  <p className="sup-muted">{t('dash.common.noData')}</p>
                ) : (
                  messages.map((message) => {
                    const mine = message.isInternal;
                    return (
                      <div key={message.id} className={`sup-msg ${mine ? 'sup-msgInternal' : ''}`}>
                        <div className="sup-msgMeta">
                          <strong>{mine ? s('tk.internal') : message.sender?.name ?? '—'}</strong>
                          <small>{fmtDate(message.createdAt)}</small>
                        </div>
                        <p>{message.message}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {!closed && (
                <form
                  className="sup-tk-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendReply();
                  }}
                >
                  <label className="sup-tk-internalToggle">
                    <input
                      type="checkbox"
                      checked={internalReply}
                      onChange={(e) => setInternalReply(e.target.checked)}
                      disabled={busy}
                    />
                    {s('tk.internal')}
                  </label>
                  <textarea
                    rows={2}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder={internalReply ? s('tk.notePh') : s('tk.replyPh')}
                    aria-label={s('tk.replyPh')}
                    disabled={busy}
                  />
                  <button type="submit" className="sup-btn sup-btnPrimary" disabled={busy || !replyDraft.trim()}>
                    {internalReply ? s('tk.addNote') : s('tk.send')}
                  </button>
                </form>
              )}
              {closed && <p className="sup-muted">{s('tk.closedHint')}</p>}
            </div>
          ) : null}
        </Modal>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
