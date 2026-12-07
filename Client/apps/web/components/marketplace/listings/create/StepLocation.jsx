'use client';

import { useEffect, useState } from 'react';
import { governoratesFor } from '@bikia/i18n/dictionaries';
import { getAccessToken } from '@/api/client';
import { getAddresses } from '@/api/auth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { SHIPPING_RESPONSIBILITIES, errorText } from '@/lib/listings/create';
import { Choice, Field, Select, TextInput } from './CreateFields';
import s from './CreateListing.module.css';

export default function StepLocation({ form, set, errors, t }) {
  const { lang } = usePreferences();
  const [addresses, setAddresses] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const govNames = governoratesFor(lang);
  const e = (k) => errorText(t, errors[k]);

  useEffect(() => {
    if (!getAccessToken()) return undefined;
    let alive = true;
    getAddresses()
      .then((res) => {
        if (alive) setAddresses(Array.isArray(res?.data?.addresses) ? res.data.addresses : []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const pickAddress = (id) => {
    setSelectedId(id);
    const chosen = addresses.find((item) => item.id === id);
    if (!chosen) return;
    const gov = govNames[chosen.gov] ?? '';
    const full = [chosen.street, chosen.building ? `${t('addr.building')} ${chosen.building}` : '', chosen.details, gov]
      .filter(Boolean)
      .join(', ');
    set({ country: form.country || 'Egypt', city: chosen.city || form.city, address: full });
  };

  return (
    <div className={s.grid2}>
      {addresses.length > 0 && (
        <Field id="lc-saved-address" label={t('addr.title')} full>
          <Select id="lc-saved-address" value={selectedId} onChange={pickAddress} placeholder={t('addr.select')}>
            {addresses.map((addr) => (
              <option key={addr.id} value={addr.id}>
                {`${govNames[addr.gov] ?? ''} · ${addr.city} — ${addr.street}`}
              </option>
            ))}
          </Select>
        </Field>
      )}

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

      {form.shippingResponsibility === 'platform' && (
        <p className={s.shipNote} role="note">{t('listings.new.ship.platformNote')}</p>
      )}
    </div>
  );
}
