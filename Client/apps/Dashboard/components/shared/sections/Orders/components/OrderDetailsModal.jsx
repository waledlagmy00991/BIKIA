import Badge from './Badge';
import Field from './Field';
import { Modal } from './Feedback';
import { SHIP_STEPS, TONES } from '../constants';

export default function OrderDetailsModal({ order: d, s, money, date, onClose }) {
  return (
    <Modal title={`${d.id} · ${d.title}`} wide onClose={onClose} closeLabel={s('close')}>
      <dl className="so-detailGrid">
        <Field label={s('filter_type')}>{s(`type_${d.kind}`)}</Field>
        <Field label={d.kind === 'auction' ? s('winner') : s('buyer')}>{d.buyer.name}<small>{d.buyer.email}</small></Field>
        <Field label={s('qty')}>{d.qty}</Field>
        <Field label={d.kind === 'auction' ? s('winningBid') : s('unitPrice')}>{money(d.kind === 'auction' ? d.bid : d.unit)}</Field>
        <Field label={s('total')}><strong>{money(d.total)}</strong></Field>
        <Field label={s('paymentStatus')}><Badge tone={TONES[d.payment]}>{s(`pay_${d.payment}`)}</Badge></Field>
        {d.kind === 'auction' && <Field label={s('deposit')}>{s(`dep_${d.deposit}`)}</Field>}
        <Field label={s('reqDate')}>{date(d.createdAt, true)}</Field>
        {d.deadline && <Field label={s('deadline')}>{date(d.deadline, true)}</Field>}
        <Field label={s('delivery')}>{d.buyer.address}, {d.buyer.city}<small>{s('phone')}: <span dir="ltr">{d.buyer.phone}</span></small></Field>
      </dl>
      {d.status === 'paid' && (
        <>
          <h3 className="so-sub">{s('timeline')}</h3>
          <ol className="so-steps">
            {SHIP_STEPS.map((st, i) => (
              <li key={st} className={d.shipping !== 'cancelled' && i <= SHIP_STEPS.indexOf(d.shipping) ? 'so-stepOn' : ''}>{s(`ship_${st}`)}</li>
            ))}
          </ol>
          {d.shipping === 'cancelled' && <Badge tone="bad">{s('ship_cancelled')}</Badge>}
        </>
      )}
    </Modal>
  );
}
