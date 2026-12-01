'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getSessionUser } from '@/lib/auth/client';
import { getInspections } from '@/api/inspections';
import ListingActions from './ListingActions';
import sharedStyles from '../listings.module.css';
import styles from './ListingDetails.module.css';

const SHIPPING_PARTIES = ['seller', 'buyer', 'platform'];
const QUANTITY_MODES = ['fixed', 'dynamic'];
const CONDITIONS = ['new', 'used', 'scrap'];

function Arrow({ direction }) {
  const path = direction === 'previous' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6';
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function yesNoLabel(t, value) {
  if (value === true || value === 'yes') return t('listings.new.yes');
  if (value === false || value === 'no') return t('listings.new.no');
  return '';
}

function buildDetails(t, listing) {
  const conditionLabel = CONDITIONS.includes(listing.condition) ? t(`listings.cond.${listing.condition}`) : listing.condition;
  const quantityMode = listing.quantityMode ?? listing.type;
  const quantityModeLabel = QUANTITY_MODES.includes(quantityMode) ? t(`listings.new.qm.${quantityMode}`) : '';
  const shippingLabel = SHIPPING_PARTIES.includes(listing.shippingResponsibility) ? t(`listings.new.ship.${listing.shippingResponsibility}`) : '';
  const rows = [
    [t('listings.category'), listing.category],
    [t('listings.filter.location'), listing.location],
    [t('listings.filter.condition'), conditionLabel],
    [t('listings.new.f.quantityMode'), quantityModeLabel],
    [t('listings.quantity'), listing.quantity],
    [t('listings.new.f.minQty'), listing.minimumOrder ? `${listing.minimumOrder} ${listing.unit ?? ''}` : ''],
    [t('listings.new.f.negotiable'), yesNoLabel(t, listing.negotiable)],
    [t('listings.new.f.shippingIncluded'), yesNoLabel(t, listing.shippingIncluded)],
    [t('listings.new.f.shippingResponsibility'), shippingLabel],
    [t('listings.new.f.country'), listing.country],
    [t('listings.new.f.city'), listing.city],
  ];
  return rows.filter(([, value]) => value);
}

function inspectionFrom(payload) {
  const data = payload?.data ?? payload;
  const raw = Array.isArray(data) ? data[0] : (data?.inspection ?? data);
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: raw.id,
    ...(raw.listingId ? { listingId: raw.listingId } : {}),
    ...(raw.auctionId ? { auctionId: raw.auctionId } : {}),
    fee: raw.fee,
    status: raw.status,
    requestedAt: raw.requestedAt,
    paidAt: raw.paidAt,
    completedAt: raw.completedAt,
  };
}

export default function ListingDetails({ listing }) {
  const { t } = usePreferences();
  const [viewerInspection, setViewerInspection] = useState(null);

  useEffect(() => {
    if (!getSessionUser()) return undefined;
    let alive = true;
    getInspections({ listingId: listing.id })
      .then((payload) => {
        if (alive) setViewerInspection(inspectionFrom(payload));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [listing.id]);

  const rating = Math.max(0, Math.min(5, Math.round(listing.rating || 0)));
  const details = buildDetails(t, listing);
  const videos = Array.isArray(listing.videos) ? listing.videos.filter((video) => typeof video === 'string') : [];
  const galleryImages = Array.isArray(listing.images)
    ? listing.images.filter((image) => typeof image === 'string' && image.trim())
    : [];
  const galleryId = `listing-gallery-${String(listing.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const showGalleryControls = galleryImages.length > 1;

  return (
    <main className={sharedStyles.page}>
      <Link href="/listings" className={styles.detailsBack}>
        ← {t('listings.title')}
      </Link>
      <article className={styles.detailCard}>
        <div className={styles.detailMedia}>
          <div className={styles.gallery}>
            {galleryImages.length ? (
              galleryImages.map((image, index) => {
                const previousIndex = (index - 1 + galleryImages.length) % galleryImages.length;
                const nextIndex = (index + 1) % galleryImages.length;
                return (
                  <div className={styles.gallerySlide} id={`${galleryId}-${index}`} key={`${image}-${index}`}>
                    <img className={styles.galleryImage} src={image} alt={`${listing.title} ${index + 1}`} loading={index === 0 ? 'eager' : 'lazy'} />
                    {showGalleryControls && (
                      <>
                        <a href={`#${galleryId}-${previousIndex}`} className={`${styles.galleryArrow} ${styles.galleryPrevious}`} aria-label={t('listings.new.prev')}>
                          <Arrow direction="previous" />
                        </a>
                        <a href={`#${galleryId}-${nextIndex}`} className={`${styles.galleryArrow} ${styles.galleryNext}`} aria-label={t('listings.new.next')}>
                          <Arrow direction="next" />
                        </a>
                        <span className={styles.galleryCount} aria-live="polite">
                          {index + 1} / {galleryImages.length}
                        </span>
                      </>
                    )}
                  </div>
                );
              })
            ) : (
              <div className={styles.galleryPlaceholder}>{t('listings.noImage')}</div>
            )}
          </div>
          {videos.map((video, index) => (
            <video key={`${video}-${index}`} src={video} controls preload="metadata" className={styles.detailVideo} />
          ))}
        </div>
        <div className={styles.detailBody}>
          {listing.category && <span className={sharedStyles.cardCat}>{listing.category}</span>}
          <h1 className={sharedStyles.title}>{listing.title}</h1>
          <div className={sharedStyles.cardPrice}>
            <b>{listing.price} EGP</b>
            <span>/ {listing.unit}</span>
          </div>
          <div className={sharedStyles.rating} aria-label={`${rating} / 5`}>
            <span aria-hidden="true">
              {'★'.repeat(rating)}
              {'☆'.repeat(5 - rating)}
            </span>
            <span className={sharedStyles.ratingCount}>{listing.ratingCount ? `${listing.rating} · ${listing.ratingCount} ${t('listings.reviews')}` : t('listings.noRatings')}</span>
          </div>
          {listing.description && (
            <section className={styles.detailSection}>
              <h2>{t('listings.description')}</h2>
              <p>{listing.description}</p>
            </section>
          )}
          {listing.specification && (
            <section className={styles.detailSection}>
              <h2>{t('listings.new.f.specification')}</h2>
              <p>{listing.specification}</p>
            </section>
          )}
          {listing.quantityNotes && (
            <section className={styles.detailSection}>
              <h2>{t('listings.notes')}</h2>
              <p>{listing.quantityNotes}</p>
            </section>
          )}
          {details.length > 0 && (
            <dl className={styles.detailFacts}>
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <ListingActions listing={listing} viewerInspection={viewerInspection} />
        </div>
      </article>
    </main>
  );
}
