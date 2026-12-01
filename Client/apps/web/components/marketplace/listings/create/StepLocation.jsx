'use client';

import { Choice, Field, TextInput } from './CreateFields';
import { SHIPPING_RESPONSIBILITIES, errorText } from '@/lib/listings/create';
import s from './CreateListing.module.css';

export default function StepLocation({ form, set, errors, t }) {
  const e = (k) => errorText(t, errors[k]);

  return (
    <div className={s.grid2}>
      <Field id="lc-country" label={t('listings.new.f.country')} error={e('country')}>
        <TextInput id="lc-country" value={form.country} onChange={(v) => set({ country: v })} error={e('country')} placeholder={t('listings.new.ph.country')} maxLength={60} />
      </Field>

      <Field id="lc-city" label={t('listings.new.f.city')} error={e('city')}>
        <TextInput id="lc-city" value={form.city} onChange={(v) => set({ city: v })} error={e('city')} placeholder={t('listings.new.ph.city')} maxLength={60} />
      </Field>

      <Field id="lc-address" label={t('listings.new.f.address')} error={e('address')} full>
        <TextInput id="lc-address" value={form.address} onChange={(v) => set({ address: v })} error={e('address')} placeholder={t('listings.new.ph.address')} maxLength={200} />
      </Field>

      <Choice name="shippingResponsibility" legend={t('listings.new.f.shippingResponsibility')} value={form.shippingResponsibility} onChange={(v) => set({ shippingResponsibility: v })} error={e('shippingResponsibility')} spaced full options={SHIPPING_RESPONSIBILITIES.map((r) => ({ value: r, label: t(`listings.new.ship.${r}`), }))} />
    </div>
  );
}
