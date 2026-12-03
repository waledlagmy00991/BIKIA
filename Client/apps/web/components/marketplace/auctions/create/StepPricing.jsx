'use client';

import { Field, TextInput } from '../../listings/create/CreateFields';
import { cleanNumber, errorText } from '@/lib/listings/create';
import { previewValues } from '@/lib/auctions/create';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

function MoneyField({ id, label, hint, error, value, onChange, t }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className={s.inline}>
        <div className={s.inlineMain}>
          <TextInput id={id} value={value} inputMode="decimal" className={s.num} onChange={(next) => onChange(cleanNumber(next))} error={error} hint={hint} maxLength={14} />
        </div>
        <span className={s.currency}>{t('auc.unit.egp')}</span>
      </div>
    </Field>
  );
}

function BidPreview({ form, t }) {
  const preview = previewValues(form);
  if (!preview) return null;
  const money = (value) => `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${t('auc.unit.egp')}`;
  const reach = preview.bids === 1 ? 'auc.new.preview.reach.one' : 'auc.new.preview.reach.many';

  return (
    <section className={`${s.full} ${a.preview}`} aria-labelledby="auc-preview-title">
      <h3 id="auc-preview-title" className={a.previewTitle}>
        {t('auc.new.preview.title')}
      </h3>
      <dl className={a.tiles}>
        <div className={a.tile}>
          <dt>{t('auc.new.preview.opening')}</dt>
          <dd>{money(preview.opening)}</dd>
        </div>
        <div className={a.tile}>
          <dt>{t('auc.new.preview.firstBid')}</dt>
          <dd>{money(preview.firstBid)}</dd>
        </div>
        <div className={`${a.tile} ${preview.reserve ? a.tileKey : ''}`}>
          <dt>{t('auc.new.preview.reserve')}</dt>
          <dd>{preview.reserve ? money(preview.reserve) : t('auc.new.preview.none')}</dd>
        </div>
      </dl>
      {preview.reserve && <p className={s.hint}>{t(reach).replace('{n}', preview.bids)}</p>}
    </section>
  );
}

export default function StepPricing({ form, set, errors, t }) {
  const e = (key) => errorText(t, errors[key]);
  const on = form.useReserve;

  return (
    <div className={s.grid2}>
      <MoneyField id="auc-startPrice" label={t('auc.form.startPrice')} hint={t('auc.form.startPriceHint')} error={e('startPrice')} value={form.startPrice} onChange={(value) => set({ startPrice: value })} t={t} />
      <MoneyField id="auc-increment" label={t('auc.form.increment')} hint={t('auc.form.incrementHint')} error={e('increment')} value={form.increment} onChange={(value) => set({ increment: value })} t={t} />

      <section className={`${s.full} ${a.reserve} ${on ? a.reserveOn : ''}`} aria-labelledby="auc-reserve-title">
        <div className={a.reserveHead}>
          <div className={a.reserveText}>
            <h3 id="auc-reserve-title">
              {t('auc.new.reserve.title')}
              <span className={a.optional}>{t('auc.new.optional')}</span>
            </h3>
            <p className={s.hint}>{t('auc.new.reserve.lead')}</p>
          </div>
          <label className={a.switch}>
            <input type="checkbox" role="switch" checked={on} aria-label={t('auc.new.reserve.toggle')} onChange={(event) => set({ useReserve: event.target.checked, reserve: '' })} />
            <span className={a.switchTrack} aria-hidden="true">
              <span className={a.switchThumb} />
            </span>
          </label>
        </div>
        {on && (
          <div className={a.reveal}>
            <div className={a.revealInner}>
              <MoneyField id="auc-reserve" label={t('auc.new.reserve.field')} hint={t('auc.new.reserve.hint')} error={e('reserve')} value={form.reserve} onChange={(value) => set({ reserve: value })} t={t} />
              <p className={a.explain}>{t('auc.new.reserve.explain')}</p>
            </div>
          </div>
        )}
      </section>

      <BidPreview form={form} t={t} />
    </div>
  );
}
