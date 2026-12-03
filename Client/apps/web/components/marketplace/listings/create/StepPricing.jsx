'use client';
import { Choice, Field, TextInput } from './CreateFields';
import { cleanNumber, errorText, unitLabel } from '@/lib/listings/create';
import s from './CreateListing.module.css';

export default function StepPricing({ form, set, errors, t, lang }) {
  const e = (k) => errorText(t, errors[k]);
  const yesNo = [
    { value: 'yes', label: t('listings.new.yes') },
    { value: 'no', label: t('listings.new.no') },
  ];

  const hint = form.unit ? t('listings.new.hint.priceUnit').replace('{unit}', unitLabel(form.unit, lang)) : t('listings.new.hint.price');

  return (
    <div className={s.grid2}>
      <Field id="lc-price" label={t('listings.new.f.price')} hint={hint} error={e('price')} full>
        <div className={s.inline}>
          <div className={s.inlineMain}>
            <TextInput id="lc-price" value={form.price} inputMode="decimal" className={s.num} onChange={(v) => set({ price: cleanNumber(v) })} error={e('price')} hint={hint} maxLength={14} />
          </div>
          <span className={s.currency}>{t('listings.new.currency')}</span>
        </div>
      </Field>
      <Choice name="negotiable" spaced legend={t('listings.new.f.negotiable')} hint={t('listings.new.hint.negotiable')} options={yesNo} value={form.negotiable} onChange={(v) => set({ negotiable: v })} error={e('negotiable')} />
      <Choice name="shippingIncluded" spaced legend={t('listings.new.f.shippingIncluded')} hint={t('listings.new.hint.shippingIncluded')} options={yesNo} value={form.shippingIncluded} onChange={(v) => set({ shippingIncluded: v })} error={e('shippingIncluded')} />
    </div>
  );
}
