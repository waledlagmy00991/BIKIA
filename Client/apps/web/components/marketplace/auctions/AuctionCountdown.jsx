'use client';

import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './auctions.module.css';

const pad = (value) => String(value).padStart(2, '0');

function remaining(milliseconds, translate) {
  const days = Math.floor(milliseconds / 86400000);
  const hours = Math.floor(milliseconds / 3600000) % 24;
  const minutes = Math.floor(milliseconds / 60000) % 60;
  const seconds = Math.floor(milliseconds / 1000) % 60;
  if (days > 0) return `${days}${translate('auc.d')} ${hours}${translate('auc.h')} ${pad(minutes)}${translate('auc.m')} ${pad(seconds)}${translate('auc.s')}`;
  return `${hours}${translate('auc.h')} ${pad(minutes)}${translate('auc.m')} ${pad(seconds)}${translate('auc.s')}`;
}

export default function AuctionCountdown({ auction, state, endsOn }) {
  const { t } = usePreferences();
  const [left, setLeft] = useState(null);

  useEffect(() => {
    const primary = state === 'upcoming' ? auction.startAt : auction.endAt;
    const fallback = state === 'upcoming' ? auction.endAt : auction.startAt;
    const target = Date.parse(primary ?? '') || Date.parse(fallback ?? '');
    if (!Number.isFinite(target)) {
      setLeft(null);
      return undefined;
    }
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [auction.startAt, auction.endAt, state]);

  const countdownLabel = left === null ? endsOn : remaining(left, t);
  const text = state === 'ended'
    ? `${t('auc.state.ended')} · ${endsOn}`
    : `${t(state === 'upcoming' ? 'auc.startsIn' : 'auc.endsIn')} ${countdownLabel}`;

  return <p className={styles.timer}>{text}</p>;
}
