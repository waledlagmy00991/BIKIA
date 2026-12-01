'use client';

import { useState } from 'react';
import Icon from '../icons';
import { useStrings } from '../Orders/useStrings';
import { CHAT_STRINGS } from './strings';
import './chat.css';

const TABS = ['all', 'unread', 'orders'];
const SHARED_FIELDS = ['id', 'item', 'qty', 'total', 'status', 'delivery'];
const INFO_FIELDS = [['infoBuyer', 'user'], ['infoCompany', 'building'], ['infoOrder', 'receipt'], ['infoStarted', 'clock'], ['infoStatus', 'info']];

export default function ChatMessaging({ lang = 'en' }) {
  const { s, dir } = useStrings(CHAT_STRINGS, lang);
  const [tab, setTab] = useState('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [draft, setDraft] = useState('');

  return (
    <div className={`ch-root ${infoOpen ? 'ch-infoShown' : ''}`} dir={dir}>
      {/* Conversation list */}
      <section className="ch-list" aria-label={s('conversations')}>
        <header className="ch-listHead">
          <h2>{s('conversations')}</h2>
        </header>
        <div className="ch-search">
          <Icon name="search" size={18} />
          <input type="search" placeholder={s('search')} aria-label={s('search')} />
        </div>
        <div className="ch-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={`ch-tab ${tab === t ? 'ch-tabOn' : ''}`} onClick={() => setTab(t)}>
              {s(`tab_${t}`)}
            </button>
          ))}
        </div>
        <div className="ch-listBody">
          <div className="ch-empty ch-emptySm">
            <span className="ch-emptyIcon"><Icon name="chat" size={26} /></span>
            <strong>{s('listEmptyTitle')}</strong>
            <span>{s('listEmptyText')}</span>
          </div>
        </div>
        <footer className="ch-previous">
          <h3>{s('previous')}</h3>
          <p>{s('previousEmpty')}</p>
        </footer>
      </section>

      {/* Chat window */}
      <section className="ch-window" aria-label={s('title')}>
        <header className="ch-winHead">
          <span className="ch-avatar" aria-hidden="true"><Icon name="user" size={22} /></span>
          <div className="ch-winTitle">
            <strong>{s('windowTitle')}</strong>
            <small>{s('windowStatus')}</small>
          </div>
          <button type="button" className="ch-iconBtn" aria-label={s('info')} aria-pressed={infoOpen} title={s('info')} onClick={() => setInfoOpen((v) => !v)}>
            <Icon name="info" size={20} />
          </button>
        </header>

        <div className="ch-messages" role="log" aria-live="polite">
          <span className="ch-day">{s('today')}</span>
          <div className="ch-empty">
            <span className="ch-emptyIcon"><Icon name="chat" size={30} /></span>
            <strong>{s('emptyTitle')}</strong>
            <span>{s('emptyText')}</span>
          </div>
        </div>

        {pickerOpen && (
          <div className="ch-picker" role="dialog" aria-label={s('pickerTitle')}>
            <header>
              <div>
                <strong>{s('pickerTitle')}</strong>
                <small>{s('pickerSub')}</small>
              </div>
              <button type="button" className="ch-iconBtn" aria-label={s('close')} onClick={() => setPickerOpen(false)}>
                <Icon name="close" size={18} />
              </button>
            </header>
            <div className="ch-empty ch-emptySm">
              <span className="ch-emptyIcon"><Icon name="receipt" size={24} /></span>
              <strong>{s('pickerEmpty')}</strong>
              <span>{s('pickerEmptyText')}</span>
            </div>
          </div>
        )}

        <form className="ch-composer" onSubmit={(e) => e.preventDefault()}>
          <div className="ch-tools">
            <button type="button" className="ch-tool" onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen}>
              <Icon name="receipt" size={17} />
              {s('shareOrder')}
            </button>
            <button type="button" className="ch-tool" aria-label={s('attach')} title={s('attach')}>
              <Icon name="clip" size={17} />
              <span className="ch-toolText">{s('attach')}</span>
            </button>
          </div>
          <div className="ch-inputRow">
            <textarea rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={s('messagePh')} aria-label={s('messagePh')} />
            <button type="submit" className="ch-send" aria-label={s('send')} disabled={!draft.trim()}>
              <Icon name="send" size={20} className="ch-flip" />
            </button>
          </div>
        </form>
      </section>

      {/* Conversation info */}
      <aside className="ch-info" aria-label={s('info')}>
        <header className="ch-infoHead">
          <h2>{s('info')}</h2>
          <button type="button" className="ch-iconBtn ch-infoClose" aria-label={s('close')} onClick={() => setInfoOpen(false)}>
            <Icon name="close" size={18} />
          </button>
        </header>
        <span className="ch-avatar ch-avatarLg" aria-hidden="true"><Icon name="user" size={30} /></span>
        <dl className="ch-facts">
          {INFO_FIELDS.map(([key, icon]) => (
            <div key={key}>
              <dt><Icon name={icon} size={16} />{s(key)}</dt>
              <dd>{s('notSet')}</dd>
            </div>
          ))}
        </dl>

        <section className="ch-shared" aria-label={s('sharedTitle')}>
          <h3><Icon name="receipt" size={17} />{s('sharedTitle')}</h3>
          <div className="ch-sharedCard">
            {SHARED_FIELDS.map((f) => (
              <div key={f}>
                <span>{s(`sh_${f}`)}</span>
                <i aria-hidden="true" />
              </div>
            ))}
          </div>
          <p>{s('sharedText')}</p>
        </section>
      </aside>
    </div>
  );
}
