import { useCallback, useMemo, useState } from 'react';
import { Modal, Toast } from '../Orders/components/Feedback';
import { useStrings } from '../Orders/useStrings';
import PageIntro from '../AdminShared/PageIntro';
import '../AdminShared/admin-sections.css';
import { MOCK_NOTIFICATIONS, NTF_STRINGS } from './strings';

const TONE = { accepted: 'ok', rejected: 'bad', processing: 'warn', shipped: 'info', delivered: 'ok', auction: 'warn', won: 'ok', message: 'info' };
const ICON = {
  accepted: 'M5 13l4 4L19 7',
  rejected: 'M6 6l12 12M18 6 6 18',
  processing: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  shipped: 'M3 6h11v10H3zM14 10h4l3 3v3h-7',
  delivered: 'M3 9l9-6 9 6v11H3zM9 20v-7h6v7',
  auction: 'm14 3 7 7M5 9l4-4 10 10-4 4zM3 21l6-6',
  won: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3',
  message: 'M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-5.5A8 8 0 1 1 21 12z',
};

function TypeIcon({ type }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON[type]} />
    </svg>
  );
}

// Notifications: mock data + local state. `onNavigate(sectionId)` switches dashboard sections.
// `canOpen(sectionId)` says whether the current role can see that section.
export default function AdminNotifications({ lang = 'en', onNavigate, canOpen = () => true }) {
  const { s, date, dir } = useStrings(NTF_STRINGS, lang);
  const L = lang === 'ar' ? 'ar' : 'en';
  const [items, setItems] = useState(() => {
    const now = Date.now();
    return MOCK_NOTIFICATIONS.map((n) => ({ ...n, at: now - n.ago }));
  });
  const [filter, setFilter] = useState('all');
  const [detail, setDetail] = useState(null);
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);
  const say = (text) => setToast({ text, k: Date.now() });

  const unreadCount = items.filter((n) => !n.read).length;
  const visible = useMemo(
    () => items.filter((n) => (filter === 'all' ? true : filter === 'unread' ? !n.read : n.read)).sort((a, b) => b.at - a.at),
    [items, filter],
  );
  const markRead = (id) => setItems((l) => l.map((n) => (n.id === id ? { ...n, read: true } : n)));
  const markAll = () => { setItems((l) => l.map((n) => ({ ...n, read: true }))); say(s('allToast')); };
  const remove = (id) => { setItems((l) => l.filter((n) => n.id !== id)); setDetail(null); say(s('deletedToast')); };
  const linkable = (n) => n.target && onNavigate && canOpen(n.target);

  const open = (n) => {
    markRead(n.id);
    if (linkable(n)) onNavigate(n.target);
    else setDetail(n);
  };

  const tabs = [['all', s('all'), items.length], ['unread', s('unread'), unreadCount], ['read', s('read'), items.length - unreadCount]];

  return (
    <div className="ux-root" dir={dir}>
      <PageIntro
        title={s('title')}
        subtitle={s('subtitle')}
        badge={unreadCount ? `${unreadCount} ${s('unread')}` : null}
        actions={<button type="button" className="ux-btn" onClick={markAll} disabled={!unreadCount}>{s('markAll')}</button>}
      />
      <div className="so-tabs ntf-tabs" role="tablist">
        {tabs.map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={filter === key} className={`so-tab ${filter === key ? 'so-tabOn' : ''}`} onClick={() => setFilter(key)}>
            {label} <span className="so-count">{count}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="so-empty"><strong>{s('emptyTitle')}</strong><span>{s('emptyDesc')}</span></div>
      ) : (
        <ul className="ntf-list">
          {visible.map((n) => (
            <li key={n.id} className={`ntf-item ${n.read ? '' : 'ntf-unread'}`}>
              <button type="button" className="ntf-main" onClick={() => open(n)}>
                <span className={`ntf-icon ux-tone_${TONE[n.type]}`}><TypeIcon type={n.type} /></span>
                <span className="ntf-text">
                  <span className="ntf-title">
                    {s(`t_${n.type}`)}
                    {!n.read && <span className="ntf-new">{s('newBadge')}</span>}
                  </span>
                  <span className="ntf-body">{n.body[L]}</span>
                  <time className="ntf-time" dateTime={new Date(n.at).toISOString()}>{date(n.at, true)}</time>
                </span>
              </button>
              <div className="ntf-actions">
                {!n.read && <button type="button" className="ux-btn ux-btnSm" onClick={() => markRead(n.id)}>{s('markRead')}</button>}
                <button type="button" className="ux-btn ux-btnSm ux-btnDanger" onClick={() => remove(n.id)}>{s('delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {detail && (
        <Modal
          title={s('detailsTitle')}
          closeLabel={s('close')}
          onClose={() => setDetail(null)}
          footer={
            <>
              <button type="button" className="so-btn so-danger" onClick={() => remove(detail.id)}>{s('delete')}</button>
              <button type="button" className="so-btn" onClick={() => setDetail(null)}>{s('close')}</button>
            </>
          }
        >
          <h3 className="ux-modalTitle">{s(`t_${detail.type}`)}</h3>
          <p className="so-text">{detail.body[L]}</p>
          <dl className="ux-detail">
            <div><dt>{s('type')}</dt><dd>{s(`t_${detail.type}`)}</dd></div>
            <div><dt>{s('received')}</dt><dd>{date(detail.at, true)}</dd></div>
            {detail.ref && <div><dt>{s('reference')}</dt><dd>{detail.ref}</dd></div>}
          </dl>
        </Modal>
      )}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
