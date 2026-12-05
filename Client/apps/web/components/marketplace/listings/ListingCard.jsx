'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import FlairButton from '@bikia/ui/FlairButton';
import { FAVORITES_EVENT, readFavorites, writeFavorites } from '@/lib/listings/favorites';
import { useLoginGate } from '@/components/auth/LoginGate';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { logAction } from '@/lib/log';
import styles from './listings.module.css';

function FavoriteButton({ listing, label, removeLabel }) {
  const gate = useLoginGate();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const sync = () => setSaved(readFavorites().some((item) => String(item.id) === String(listing.id)));
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('bikia-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('bikia-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, [listing.id]);

  const toggle = () => {
    if (gate && !gate.requireLogin('favorite')) return;
    const favorites = readFavorites();
    const exists = favorites.some((item) => String(item.id) === String(listing.id));
    const next = exists ? favorites.filter((item) => String(item.id) !== String(listing.id)) : [...favorites, listing];
    writeFavorites(next);
    logAction(exists ? 'listings.favoriteRemove' : 'listings.favoriteAdd', { id: String(listing.id), title: listing.title });
  };

  return (
    <FlairButton type="button" className={styles.favoriteButton} aria-label={saved ? removeLabel : label} aria-pressed={saved} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
      </svg>
    </FlairButton>
  );
}

export default function ListingCard({ listing, labels, footer = null }) {
  const { t } = usePreferences();
  const typeKey = String(listing.type ?? '').toLowerCase() === 'dynamic' ? 'dynamic' : 'fixed';
  return (
    <li className={styles.card}>
      <article className={styles.cardContent}>
        {listing.href && (
          <Link href={listing.href} className={styles.cardHit} aria-label={listing.title} onClick={() => logAction('listings.viewDetails', { id: String(listing.id), title: listing.title })} />
        )}
        <div className={styles.cardImage}>
          {listing.images?.[0] ? <img src={listing.images[0]} alt={listing.title} loading="lazy" /> : <div className={styles.cardImagePlaceholder}>{labels.noImage}</div>}
          <FavoriteButton listing={listing} label={labels.favorite} removeLabel={labels.removeFavorite} />
          <span className={`${styles.cardType} ${styles[`cardType_${typeKey}`]}`}>
            {t(`listings.type.${typeKey}`)}
          </span>
        </div>
        <div className={styles.cardBody}>
          {listing.category && <span className={styles.cardCat}>{listing.category}</span>}
          <h2>{listing.title}</h2>
          <p className={styles.cardMeta}>
            <span>{listing.location}</span>
          </p>
          {listing.quantity && (
            <p className={styles.cardQty}>
              <span>{labels.quantity || 'Quantity'}:</span> <b>{listing.quantity}</b>
            </p>
          )}
          <div className={styles.cardPrice}>
            <b>{listing.price} {labels.currency || 'BAME'}</b>
            <span>/ {listing.unit}</span>
          </div>
          {listing.href && (
            <Link href={listing.href} className={styles.detailsLink} onClick={() => logAction('listings.viewDetails', { id: String(listing.id), title: listing.title })}>
              {labels.viewDetails} →
            </Link>
          )}
        </div>
        {footer}
      </article>
    </li>
  );
}
