import Badge from './Badge';
import Field from './Field';
import Thumb from './Thumb';
import { SHIP_ALL, SHIP_STEPS, TONES, clock } from '../constants';

// One order row. Rendered only for records passed in via props.
export default function OrderCard({ order: o, tab, now, s, money, date, onAccept, onDecline, onCancelAwaiting, onShip, onDetails }) {
  return (
    <li className="so-card">
      <Thumb order={o} />
      <div className="so-main">
        <div className="so-titleRow">
          <span>{s('orderDate')}: {date(o.createdAt)}</span>
          <span className="so-kind">{s(`type_${o.kind}`)}</span>
          {tab === 'requests' && <Badge tone={TONES[o.status]}>{s(`reqStatus_${o.status}`)}</Badge>}
          {tab === 'awaiting' && <Badge tone={TONES[o.status]}>{s(`awStatus_${o.status}`)}</Badge>}
          {tab === 'orders' && <Badge tone={TONES[o.shipping]}>{s(`ship_${o.shipping}`)}</Badge>}
          {tab !== 'requests' && <Badge tone={TONES[o.payment]}>{s(`pay_${o.payment}`)}</Badge>}
        </div>
        <h3 className="so-name">{o.title}</h3>
        <dl className="so-fields">
          <Field label={o.kind === 'auction' ? s('winner') : s('buyer')}>{o.buyer.name}</Field>
          {o.kind === 'auction' ? (
            <>
              <Field label={s('winningBid')}>{money(o.bid)}</Field>
              <Field label={s('deposit')}>{s(`dep_${o.deposit}`)}</Field>
            </>
          ) : (
            <>
              <Field label={s('qty')}>{o.qty}</Field>
              <Field label={tab === 'requests' ? s('offered') : tab === 'awaiting' ? s('agreed') : s('unitPrice')}>{money(o.unit)}</Field>
            </>
          )}
          <Field label={tab === 'orders' ? s('finalPrice') : s('total')}><strong>{money(o.total)}</strong></Field>
          <Field label={tab === 'requests' ? s('reqDate') : s('orderDate')}>{date(o.createdAt)}</Field>
          {tab === 'orders' && <Field label={s('delivery')}>{o.buyer.city}</Field>}
        </dl>
        {o.kind === 'auction' && tab === 'awaiting' && o.status === 'awaiting' && <p className="so-note">{s('autoWinner')}</p>}
      </div>

      <div className="so-side">
        {tab === 'awaiting' && (
          <div className={`so-timer ${o.status !== 'awaiting' ? 'so-timerOff' : ''} ${o.status === 'awaiting' && o.deadline - now < 2 * 3600 * 1000 ? 'so-timerUrgent' : ''}`}>
            {o.status === 'awaiting' ? (
              <>
                <span>{s('timeLeft')}</span>
                <b dir="ltr">{clock(o.deadline - now)}</b>
              </>
            ) : (
              <span>{s('expiredAt')} {date(o.deadline, true)}</span>
            )}
            <small>{s('deadline')}: {date(o.deadline, true)}</small>
          </div>
        )}

        {tab === 'orders' && (
          <label className="so-select">
            <span>{s('shippingStatus')}</span>
            <select value={o.shipping} onChange={(e) => onShip(o, e.target.value)} disabled={o.shipping === 'cancelled'}>
              {SHIP_ALL.map((v) => <option key={v} value={v}>{s(`ship_${v}`)}</option>)}
            </select>
          </label>
        )}

        <div className="so-actions">
          {tab === 'requests' && o.status === 'new' && (
            <>
              <button type="button" className="so-primary" onClick={() => onAccept(o)}>{s('accept')}</button>
              <button type="button" className="so-danger" onClick={() => onDecline(o)}>{s('decline')}</button>
            </>
          )}
          {tab === 'awaiting' && o.status === 'awaiting' && o.kind === 'listing' && (
            <button type="button" className="so-danger" onClick={() => onCancelAwaiting(o)}>{s('cancelAwaiting')}</button>
          )}
          {tab === 'orders' && SHIP_STEPS.indexOf(o.shipping) > -1 && o.shipping !== 'completed' && (
            <button type="button" className="so-primary" onClick={() => onShip(o, SHIP_STEPS[SHIP_STEPS.indexOf(o.shipping) + 1])}>{s('next')}</button>
          )}
          <button type="button" className="so-ghost" onClick={() => onDetails(o.id)}>{s('details')}</button>
        </div>
      </div>
    </li>
  );
}
