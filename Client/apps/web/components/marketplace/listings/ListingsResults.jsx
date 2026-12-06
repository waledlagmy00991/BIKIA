'use client';

import Link from 'next/link';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import ListingCard from './ListingCard';
import styles from './listings.module.css';

export default function ListingsResults({ results = [], filtered }) {
  const { t } = usePreferences();

  if (results.length > 0) {
    return (
      <ul className={styles.grid}>
        {results.map((l) => (
          <ListingCard key={l.id} listing={l} labels={{ favorite: t('listings.favorite'), removeFavorite: t('listings.removeFavorite'), noImage: t('listings.noImage'), viewDetails: t('listings.viewDetails'), quantity: t('listings.quantity'), currency: t('auc.unit.egp') }} />
        ))}
      </ul>
    );
  }

  return (
    <div className={styles.empty} role="status">
      <h2>{filtered ? t('listings.emptyMatch') : t('listings.emptyNone')}</h2>
      <p>{filtered ? t('listings.emptyMatchText') : t('listings.emptyNoneText')}</p>
      {filtered && (
        <Link href="/listings" className={styles.clear}>
          {t('listings.clear')}
        </Link>
      )}
    </div>
  );
}
