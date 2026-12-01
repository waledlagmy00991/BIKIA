'use client';

import { useState } from 'react';
import Icon from '../icons';
import { useStrings } from '../Orders/useStrings';
import { DELIVERY_STRINGS, GOVERNORATES } from './strings';
import './delivery.css';

const STEPS = { delivery: ['confirmed', 'preparing', 'out', 'delivered'], pickup: ['confirmed', 'preparing', 'ready', 'collected'] };
const STEP_ICON = { confirmed: 'check', preparing: 'box', out: 'truck', delivered: 'flag', ready: 'store', collected: 'flag' };
const FILTERS = ['all', 'delivery', 'pickup', 'issue'];
const STATUSES = [['pending', 'clock'], ['progress', 'truck'], ['done', 'check'], ['issue', 'alert']];

function Field({ label, optional, hint, children, wide, htmlFor }) {
  return (
    <div className={`dp-field ${wide ? 'dp-wide' : ''}`}>
      <label htmlFor={htmlFor}>
        {label}
        {optional && <em>{optional}</em>}
      </label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export default function DeliveryPickup({ lang = 'en' }) {
  const { s, dir } = useStrings(DELIVERY_STRINGS, lang);
  const [mode, setMode] = useState('delivery');
  const [filter, setFilter] = useState('all');
  const governorates = GOVERNORATES[lang] ?? GOVERNORATES.en;

  return (
    <div className="dp-root" dir={dir}>
      <p className="dp-intro">{s('subtitle')}</p>

      <section className="dp-card" aria-labelledby="dp-mode">
        <h2 id="dp-mode" className="dp-cardTitle">{s('mode')}</h2>
        <div className="dp-modes" role="radiogroup" aria-labelledby="dp-mode">
          {['delivery', 'pickup'].map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={`dp-mode ${mode === m ? 'dp-modeOn' : ''}`} onClick={() => setMode(m)}>
              <span className="dp-modeIcon"><Icon name={m === 'delivery' ? 'truck' : 'store'} size={26} /></span>
              <span className="dp-modeText">
                <strong>{s(m)}</strong>
                <small>{s(`${m}Hint`)}</small>
              </span>
              <i className="dp-radio" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <div className="dp-grid">
        <section className="dp-card" aria-labelledby="dp-form">
          <header className="dp-cardHead">
            <div>
              <h2 id="dp-form" className="dp-cardTitle">{s('formTitle')}</h2>
              <p className="dp-cardSub">{s(mode === 'delivery' ? 'formDeliverySub' : 'formPickupSub')}</p>
            </div>
            <span className="dp-chip dp-chipInfo"><Icon name={mode === 'delivery' ? 'truck' : 'store'} size={15} />{s(mode)}</span>
          </header>

          <form className="dp-form" onSubmit={(e) => e.preventDefault()} noValidate>
            <Field label={s('governorate')} htmlFor="dp-gov">
              <select id="dp-gov" defaultValue="">
                <option value="" disabled>{s('governoratePh')}</option>
                {governorates.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label={s('area')} htmlFor="dp-area">
              <input id="dp-area" type="text" placeholder={s('areaPh')} autoComplete="address-level2" />
            </Field>
            <Field label={s('street')} htmlFor="dp-street">
              <input id="dp-street" type="text" placeholder={s('streetPh')} autoComplete="address-line1" />
            </Field>
            <Field label={s('building')} htmlFor="dp-building">
              <input id="dp-building" type="text" inputMode="numeric" placeholder={s('buildingPh')} />
            </Field>
            <Field label={s('address')} htmlFor="dp-address" wide>
              <textarea id="dp-address" rows={3} placeholder={s('addressPh')} />
            </Field>
            <Field label={s('landmark')} optional={s('optional')} htmlFor="dp-landmark">
              <input id="dp-landmark" type="text" placeholder={s('landmarkPh')} />
            </Field>
            <Field label={s('phone')} hint={s('phoneHint')} htmlFor="dp-phone">
              <input id="dp-phone" type="tel" dir="ltr" inputMode="tel" placeholder="+20" autoComplete="tel" />
            </Field>
            <div className="dp-actions dp-wide">
              <button type="reset" className="dp-ghost">{s('reset')}</button>
              <button type="submit" className="dp-primary">{s('save')}</button>
            </div>
          </form>
        </section>

        <aside className="dp-side">
          <section className="dp-card" aria-labelledby="dp-track">
            <h2 id="dp-track" className="dp-cardTitle">{s('trackTitle')}</h2>
            <p className="dp-cardSub">{s('trackSub')}</p>
            <ol className="dp-steps">
              {STEPS[mode].map((step) => (
                <li key={step} className="dp-step">
                  <span className="dp-dot"><Icon name={STEP_ICON[step]} size={16} /></span>
                  <span className="dp-stepLabel">{s(`step_${step}`)}</span>
                </li>
              ))}
            </ol>
            <div className="dp-hint">
              <Icon name="info" size={18} />
              <div>
                <strong>{s('noSelection')}</strong>
                <span>{s('noSelectionText')}</span>
              </div>
            </div>
          </section>

          <section className="dp-card" aria-labelledby="dp-sum">
            <h2 id="dp-sum" className="dp-cardTitle">{s('summaryTitle')}</h2>
            <dl className="dp-summary">
              <div><dt><Icon name={mode === 'delivery' ? 'truck' : 'store'} size={16} />{s('sumMethod')}</dt><dd>{s(mode)}</dd></div>
              <div><dt><Icon name="pin" size={16} />{s('sumLocation')}</dt><dd className="dp-muted">{s('notSet')}</dd></div>
              <div><dt><Icon name="phone" size={16} />{s('sumContact')}</dt><dd className="dp-muted">{s('notSet')}</dd></div>
              <div><dt><Icon name="flag" size={16} />{s('sumLandmark')}</dt><dd className="dp-muted">{s('notSet')}</dd></div>
            </dl>
            <h3 className="dp-legendTitle">{s('legendTitle')}</h3>
            <ul className="dp-legend">
              {STATUSES.map(([key, icon]) => (
                <li key={key} className={`dp-chip dp-chip_${key}`}><Icon name={icon} size={14} />{s(`st_${key}`)}</li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <section className="dp-card" aria-labelledby="dp-list">
        <header className="dp-cardHead">
          <div>
            <h2 id="dp-list" className="dp-cardTitle">{s('listTitle')}</h2>
            <p className="dp-cardSub">{s('listSub')}</p>
          </div>
          <div className="dp-filters" role="tablist" aria-label={s('listTitle')}>
            {FILTERS.map((f) => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} className={`dp-filter ${filter === f ? 'dp-filterOn' : ''}`} onClick={() => setFilter(f)}>
                {s(`filter_${f}`)}
              </button>
            ))}
          </div>
        </header>
        <div className="dp-tableWrap">
          <div className="dp-thead" role="row">
            {['order', 'type', 'destination', 'status', 'updated'].map((c) => <span key={c} role="columnheader">{s(`col_${c}`)}</span>)}
          </div>
          <div className="dp-empty">
            <span className="dp-emptyIcon"><Icon name="truck" size={30} /></span>
            <strong>{s('emptyTitle')}</strong>
            <span>{s('emptyText')}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
