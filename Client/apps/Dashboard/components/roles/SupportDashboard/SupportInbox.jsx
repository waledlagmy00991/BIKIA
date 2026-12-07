'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createTranslator } from '@bikia/i18n/dictionaries';
import Icon from '../../shared/sections/icons';
import '../../shared/sections/Messages/chat.css';
import {
  addTicketInternalNote,
  getSupportTicket,
  listSupportConversations,
  replySupportTicket,
  updateTicketStatus,
} from '../../../../web/api/support';
import { getSocket } from '../../../../web/lib/socket';
import { getSessionUser } from '../../../../web/lib/auth/client';
import MessageAvatar from '../../../../web/components/chat/MessageAvatar';
import LinkifiedText from '../../../../web/components/support/LinkifiedText';
import Badge from '../../shared/sections/Orders/components/Badge';
import { Toast } from '../../shared/sections/Orders/components/Feedback';
import { SupBubblesSkeleton, SupInboxSkeleton } from './SupportSkeletons';
import './support.css';

const POLL_MS = 10000;
const FILTERS = [
  { key: 'ALL', status: '' },
  { key: 'OPEN', status: 'OPEN' },
  { key: 'IN_PROGRESS', status: 'IN_PROGRESS' },
  { key: 'WAITING_FOR_USER', status: 'WAITING_FOR_USER' },
  { key: 'RESOLVED', status: 'RESOLVED' },
  { key: 'CLOSED', status: 'CLOSED' },
];

function statusTone(status) {
  if (status === 'OPEN') return 'warn';
  if (status === 'IN_PROGRESS' || status === 'WAITING_FOR_USER') return 'info';
  if (status === 'RESOLVED') return 'ok';
  return 'muted';
}

export default function SupportInbox({ language = 'en' }) {
  const { s, date, dir } = useMemo(() => createTranslator(language, 'sup'), [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };
  const fmtTime = (ts) => {
    const value = ts ? new Date(ts) : null;
    if (!value || Number.isNaN(value.getTime())) return '';
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' }).format(value);
  };

  const searchParams = useSearchParams();
  const focusTicketId = searchParams.get('ticket');

  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [selectedMeta, setSelectedMeta] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [draft, setDraft] = useState('');
  const [internalReply, setInternalReply] = useState(false);
  const [sending, setSending] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [toast, setToast] = useState(null);
  const messagesRef = useRef(null);
  const socketRef = useRef(null);
  const socketLiveRef = useRef(false);
  const myIdRef = useRef(null);
  myIdRef.current = getSessionUser()?.id ?? getSessionUser()?.userId ?? null;

  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  const loadTickets = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const status = FILTERS.find((f) => f.key === filter)?.status || '';
      const res = await listSupportConversations({ status: status || undefined, limit: 100 });
      setTickets(Array.isArray(res?.data) ? res.data : []);
      setError('');
    } catch {
      setError(s('tk.error'));
    } finally {
      setLoading(false);
    }
  }, [filter, s]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    const onRefresh = () => {
      void loadTickets(true);
    };
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [loadTickets]);

  useEffect(() => {
    const id = setInterval(() => {
      if (socketLiveRef.current) return;
      loadTickets(true);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [loadTickets]);

  const loadDetail = useCallback(async (id, silent = false) => {
    if (!id) return;
    if (!silent) setDetailLoading(true);
    try {
      const res = await getSupportTicket(id);
      setDetail(res?.data ?? null);
    } catch {
      if (!silent) setDetail(null);
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    if (!selectedId) return undefined;
    const id = setInterval(() => {
      if (socketLiveRef.current) return;
      loadDetail(selectedId, true);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [selectedId, loadDetail]);

  const ticket = useMemo(
    () => (detail ? { ...selectedMeta, ...detail, user: detail.user ?? selectedMeta?.user } : selectedMeta),
    [detail, selectedMeta],
  );
  const messages = useMemo(
    () => (Array.isArray(ticket?.messages) ? [...ticket.messages].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) : []),
    [ticket],
  );
  const closed = ticket?.status === 'CLOSED' || ticket?.status === 'RESOLVED';

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, selectedId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((item) =>
      [item.subject, item.user?.name, item.user?.email]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [tickets, query]);

  const lastMessage = (item) => {
    const list = Array.isArray(item.messages) ? item.messages : [];
    return list.length ? list[0] : null;
  };

  const selectTicket = (item) => {
    setSelectedMeta(item);
    setSelectedId(item.id);
    setDraft('');
    setInternalReply(false);
  };

  useEffect(() => {
    if (!focusTicketId || loading) return;
    if (String(selectedId) === String(focusTicketId)) return;
    const found = tickets.find((item) => String(item.id) === String(focusTicketId));
    if (found) {
      selectTicket(found);
    } else {
      setSelectedMeta({ id: focusTicketId });
      setSelectedId(focusTicketId);
      setDraft('');
      setInternalReply(false);
    }
  }, [focusTicketId, tickets, loading, selectedId]);

  // Socket.io: join the ticket room and listen for live updates.
  useEffect(() => {
    let disposed = false;
    let sock = null;
    let handlers = null;

    getSocket().then((instance) => {
      if (disposed || !instance) return;
      sock = instance;
      socketRef.current = instance;
      socketLiveRef.current = instance.connected;

      const onMessage = (payload) => {
        if (!payload?.ticketId) return;
        if (payload.ticketId === selectedId && payload.message) {
          const incoming = { ...payload.message, mine: payload.message.senderId === myIdRef.current };
          setDetail((prev) => {
            if (!prev || (prev.messages ?? []).some((m) => m.id === incoming.id)) return prev;
            return { ...prev, messages: [...(prev.messages ?? []), incoming] };
          });
          setSelectedMeta((prev) => {
            if (!prev || (prev.messages ?? []).some((m) => m.id === incoming.id)) return prev;
            return { ...prev, messages: [...(prev.messages ?? []), incoming] };
          });
        }
        loadTickets(true);
        if (payload.ticketId === selectedId) loadDetail(payload.ticketId, true);
      };
      const onList = () => loadTickets(true);
      const onStatus = (payload) => {
        if (!payload?.ticketId) return;
        loadTickets(true);
        if (payload.ticketId === selectedId) loadDetail(payload.ticketId, true);
      };
      const join = () => {
        if (selectedId) instance.emit('ticket:join', { ticketId: selectedId });
      };
      const onConnect = () => {
        join();
        socketLiveRef.current = true;
      };
      const onDisconnect = () => {
        socketLiveRef.current = false;
      };
      handlers = { onMessage, onList, onStatus, join, onConnect, onDisconnect };
      instance.on('ticket:message', onMessage);
      instance.on('ticket:list', onList);
      instance.on('ticket:status', onStatus);
      instance.on('connect', onConnect);
      instance.on('disconnect', onDisconnect);
      join();
    });

    return () => {
      disposed = true;
      if (sock && handlers) {
        sock.off('ticket:message', handlers.onMessage);
        sock.off('ticket:list', handlers.onList);
        sock.off('ticket:status', handlers.onStatus);
        sock.off('connect', handlers.onConnect);
        sock.off('disconnect', handlers.onDisconnect);
        if (selectedId) sock.emit('ticket:leave', { ticketId: selectedId });
      }
    };
  }, [selectedId, loadTickets, loadDetail]);

  const send = async () => {
    const message = draft.trim();
    if (!message || !selectedId || sending) return;
    setSending(true);
    try {
      if (internalReply) {
        await addTicketInternalNote(selectedId, message);
      } else {
        const sock = socketRef.current;
        if (sock?.connected) {
          const ack = await new Promise((resolve) => {
            sock.timeout(8000).emit('ticket:message', { ticketId: selectedId, message }, (err, res) => {
              resolve(err ? { ok: false, message: err.message } : res);
            });
          });
          if (ack?.ok === false) throw new Error(ack.message || s('tk.error'));
        } else {
          await replySupportTicket(selectedId, message);
        }
      }
      setDraft('');
      await loadDetail(selectedId);
      loadTickets(true);
    } catch (err) {
      say(err?.message || s('tk.error'), 'error');
    } finally {
      setSending(false);
    }
  };

  const setTicketStatus = async (status, setBusy, doneText) => {
    if (!selectedId || !setBusy) return;
    setBusy(true);
    try {
      await updateTicketStatus(selectedId, status);
      const sock = socketRef.current;
      if (sock?.connected) {
        sock.emit('ticket:status', { ticketId: selectedId, status });
      }
      await loadDetail(selectedId);
      loadTickets(true);
      if (doneText) say(doneText, 'success');
    } catch (err) {
      say(err?.message || s('tk.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const completeTicket = () => setTicketStatus('RESOLVED', setCompleting, s('tk.resolved'));
  const closeConversation = () => setTicketStatus('CLOSED', setClosing, s('tk.closed'));

  return (
    <div className="ch-root sup-inbox" dir={dir}>
      <section className="ch-list" aria-label={s('nav.tickets')}>
        <div className="ch-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder={s('tk.search')}
            aria-label={s('tk.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="sup-tk-filters" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`sup-tk-filter ${filter === f.key ? 'sup-tk-filterOn' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.key === 'ALL' ? s('tk.filterAll') : s(`st.${f.key}`)}
            </button>
          ))}
        </div>
        <div className="ch-listBody sup-inboxList">
          {loading ? (
            <SupInboxSkeleton count={7} />
          ) : error ? (
            <div className="ch-empty ch-emptySm">
              <span className="ch-emptyIcon"><Icon name="chat" size={26} /></span>
              <strong>{error}</strong>
            </div>
          ) : visible.length === 0 ? (
            <div className="ch-empty ch-emptySm">
              <span className="ch-emptyIcon"><Icon name="chat" size={26} /></span>
              <strong>{s('tk.empty')}</strong>
              <span>{s('tk.emptyDesc')}</span>
            </div>
          ) : (
            <ul className="sup-inboxItems">
              {visible.map((item) => {
                const last = lastMessage(item);
                const active = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`sup-inboxItem ${active ? 'sup-inboxItemOn' : ''}`}
                      onClick={() => selectTicket(item)}
                    >
                      <span className="sup-inboxAvatar" aria-hidden="true">
                        <Icon name="user" size={20} />
                      </span>
                      <span className="sup-inboxMeta">
                        <span className="sup-inboxTop">
                          <strong>{item.user?.name || item.subject}</strong>
                          <span className="sup-inboxSide">
                            <small>{fmtTime(item.messages?.[0]?.createdAt ?? item.updatedAt ?? item.createdAt)}</small>
                            <Badge tone={statusTone(item.status)}>{s(`st.${item.status}`)}</Badge>
                          </span>
                        </span>
                        <span className="sup-inboxSub">
                          {item.subject !== (item.user?.name || item.subject) ? `${item.subject} · ` : ''}
                          {last ? (last.isInternal ? s('tk.note') : last.message) : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className="ch-window" aria-label={s('tk.messages')}>
        {!selectedId ? (
          <div className="ch-empty">
            <span className="ch-emptyIcon"><Icon name="chat" size={30} /></span>
            <strong>{s('tk.empty')}</strong>
            <span>{s('tk.emptyDesc')}</span>
          </div>
        ) : (
          <>
            <header className="ch-winHead">
              <span className="ch-avatar" aria-hidden="true"><Icon name="user" size={22} /></span>
              <div className="ch-winTitle">
                <strong>{ticket?.user?.name || ticket?.subject || '…'}</strong>
                <small>
                  {ticket?.subject && ticket.subject !== ticket?.user?.name ? `${ticket.subject} · ` : ''}
                  {ticket?.user?.email ?? ''}
                </small>
              </div>
              {ticket?.status && <Badge tone={statusTone(ticket.status)}>{s(`st.${ticket.status}`)}</Badge>}
              {ticket?.status && !['RESOLVED', 'CLOSED'].includes(ticket.status) && (
                <>
                  <button
                    type="button"
                    className="sup-tk-complete"
                    onClick={completeTicket}
                    disabled={completing || closing}
                  >
                    {completing ? s('tk.resolving') : s('tk.resolve')}
                  </button>
                  <button
                    type="button"
                    className="sup-tk-complete"
                    onClick={closeConversation}
                    disabled={closing || completing}
                  >
                    {closing ? s('tk.closing') : s('tk.close')}
                  </button>
                </>
              )}
            </header>

            <div className="ch-messages sup-inboxMessages" role="log" aria-live="polite" ref={messagesRef}>
              {detailLoading && messages.length === 0 ? (
                <SupBubblesSkeleton count={4} />
              ) : messages.length === 0 ? (
                <div className="ch-empty ch-emptySm">
                  <span className="ch-emptyIcon"><Icon name="chat" size={26} /></span>
                  <strong>{s('tk.empty')}</strong>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`sup-msg ${(message.mine || message.isInternal) ? 'sup-msgEnd' : ''}`}
                  >
                    <MessageAvatar name={message.sender?.name} avatarUrl={message.sender?.avatarUrl} />
                    <div
                      className={`sup-bubble ${message.isInternal ? 'sup-bubbleInternal' : ''} ${message.mine ? 'sup-bubbleMine' : ''}`}
                    >
                      <div className="sup-bubbleMeta">
                        <strong>{message.isInternal ? s('tk.note') : message.sender?.name ?? '—'}</strong>
                        <small>{fmtDate(message.createdAt)}</small>
                      </div>
                      <p><LinkifiedText text={message.message} watchLabel={s('videoLink')} /></p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {!closed ? (
              <form
                className="ch-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <div className="ch-tools">
                  <label className="sup-tk-internalToggle">
                    <input
                      type="checkbox"
                      checked={internalReply}
                      onChange={(e) => setInternalReply(e.target.checked)}
                      disabled={sending}
                    />
                    {s('tk.note')}
                  </label>
                </div>
                <div className="ch-inputRow">
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={internalReply ? s('tk.notePh') : s('tk.replyPh')}
                    aria-label={s('tk.replyPh')}
                    disabled={sending}
                  />
                  <button type="submit" className="ch-send" aria-label={s('tk.send')} disabled={sending || !draft.trim()}>
                    <Icon name="send" size={20} className="ch-flip" />
                  </button>
                </div>
              </form>
            ) : (
              <p className="sup-muted sup-inboxClosed">{s('tk.closedHint')}</p>
            )}
          </>
        )}
      </section>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
