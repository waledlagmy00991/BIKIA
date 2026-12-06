'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getSessionUser } from '@/lib/auth/client';
import { getInspections } from '@/api/inspections';
import ListingActions from './ListingActions';
import ListingGallery from './ListingGallery';
import SpotCard from '@/components/marketplace/shared/SpotCard';
import sharedStyles from '../listings.module.css';
import styles from './ListingDetails.module.css';

const SHIPPING_PARTIES = ['seller', 'buyer', 'platform'];
const QUANTITY_MODES = ['fixed', 'dynamic'];
const CONDITIONS = ['new', 'used', 'scrap'];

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
    [t('listings.new.f.unit'), listing.unit],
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

  const details = buildDetails(t, listing);
  const videos = Array.isArray(listing.videos) ? listing.videos.filter((video) => typeof video === 'string') : [];
  const galleryImages = Array.isArray(listing.images)
    ? listing.images.filter((image) => typeof image === 'string' && image.trim())
    : [];
  const galleryLabels = { previous: t('listings.new.prev'), next: t('listings.new.next'), close: t('listings.close'), noImage: t('listings.noImage') };

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <Link href="/listings" className={styles.detailsBack}>
          ← {t('listings.back')}
        </Link>
      </div>

      <ListingGallery key={listing.id} images={galleryImages} title={listing.title} labels={galleryLabels} />

      <div className={styles.wrap}>
        {videos.map((video, index) => (
          <video key={`${video}-${index}`} src={video} controls preload="metadata" className={styles.detailVideo} />
        ))}

        <div className={styles.layout}>
          <SpotCard as="section" className={styles.infoCard} innerClassName={styles.infoInner} aria-label={listing.title}>
            {listing.category && <span className={sharedStyles.cardCat}>{listing.category}</span>}
            <h1 className={styles.infoTitle}>{listing.title}</h1>
            <div className={sharedStyles.cardPrice}>
              <b>{listing.price} BAME</b>
              <span>/ {listing.unit}</span>
            </div>
            <ListingActions listing={listing} viewerInspection={viewerInspection} />
          </SpotCard>

          <SpotCard as="section" className={styles.detailsCard}>
            {listing.description && (
              <div className={styles.detailSection}>
                <h2>{t('listings.description')}</h2>
                <p>{listing.description}</p>
              </div>
            )}
            {listing.specification && (
              <div className={styles.detailSection}>
                <h2>{t('listings.new.f.specification')}</h2>
                <p>{listing.specification}</p>
              </div>
            )}
            {listing.quantityNotes && (
              <div className={styles.detailSection}>
                <h2>{t('listings.notes')}</h2>
                <p>{listing.quantityNotes}</p>
              </div>
            )}
            {listing.storageRequirements && (
              <div className={styles.detailSection}>
                <h2>{t('listings.edit.storageRequirements')}</h2>
                <p>{listing.storageRequirements}</p>
              </div>
            )}
            {listing.defects && (
              <div className={styles.detailSection}>
                <h2>{t('listings.edit.defects')}</h2>
                <p>{listing.defects}</p>
              </div>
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
          </SpotCard>
        </div>
      </div>
    </main>
  );
}
