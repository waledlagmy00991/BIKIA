'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { governoratesFor } from '@bikia/i18n/dictionaries';
import { getAddresses } from '@/api/auth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './orders.module.css';

export function addressLabel(address, govNames) {
  if (!address) return '';
  const governorate = govNames[address.gov] ?? '';
  return [governorate, address.city, address.street].filter(Boolean).join(' · ');
}

export default function AddressPicker({ enabled, value, onChange, t }) {
  const { lang } = usePreferences();
  const govNames = governoratesFor(lang);
  const [addresses, setAddresses] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    getAddresses()
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res?.data?.addresses) ? res.data.addresses : [];
        setAddresses(list);
        if (list.length && !value) {
          const preferred = list.find((item) => item.isDefault) ?? list[0];
          onChange?.(preferred.id);
        }
      })
      .catch(() => {
        if (alive) setAddresses([]);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  if (!enabled || !addresses) return null;

  if (!addresses.length) {
    return (
      <p className={styles.info} role="alert">
        {t('orders.addressNeeded')}{' '}
        <Link href="/dashboard?section=addresses" className={styles.walletLink}>
          {t('addr.add')}
        </Link>
      </p>
    );
  }

  return (
    <label className={styles.addressPick}>
      <span>{t('orders.deliveryAddress')}</span>
      <select value={value ?? ''} onChange={(event) => onChange?.(event.target.value)}>
        {addresses.map((address) => (
          <option key={address.id} value={address.id}>
            {addressLabel(address, govNames)}
          </option>
        ))}
      </select>
    </label>
  );
}
