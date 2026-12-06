'use client';

import { DEFAULT_SORT, PRICE_MIN } from '@bikia/catalog/listings';
import FlairButton from '@bikia/ui/FlairButton';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import CameraSearch from './CameraSearch';
import VoiceSearch from './VoiceSearch';
import styles from './filter.module.css';

export default function SearchForm({ f, ceiling, onSubmit }) {
  const { t } = usePreferences();
  const maxActive = f.maxPrice < ceiling;
  const voiceLabels = {
    voice: t('listings.voice'),
    stop: t('listings.voiceStop'),
    transcribing: t('listings.transcribing'),
    unavailable: t('listings.voiceUnavailable'),
    micDenied: t('listings.micDenied'),
    failed: t('listings.voiceFailed'),
  };
  return (
    <form className={styles.search} role="search" aria-label={t('listings.searchLabel')} onSubmit={onSubmit}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input type="search" name="q" defaultValue={f.q} maxLength={80} placeholder={t('listings.placeholder')} aria-label={t('listings.searchLabel')} />
      <CameraSearch
        image={f.image}
        labels={{
          camera: t('listings.camera'),
          fromGallery: t('listings.fromGallery'),
          takePhoto: t('listings.takePhoto'),
          retake: t('listings.retake'),
          usePhoto: t('listings.usePhoto'),
          uploading: t('listings.uploading'),
          removePhoto: t('listings.removePhoto'),
          cancel: t('common.cancel'),
        }}
      />
      <VoiceSearch labels={voiceLabels} />
      {f.category && <input type="hidden" name="category" value={f.category} />}
      {f.type && <input type="hidden" name="type" value={f.type} />}
      {f.minPrice > PRICE_MIN && <input type="hidden" name="minPrice" value={f.minPrice} />}
      {maxActive && <input type="hidden" name="maxPrice" value={f.maxPrice} />}
      {f.country && <input type="hidden" name="country" value={f.country} />}
      {f.city && <input type="hidden" name="city" value={f.city} />}
      {f.condition && <input type="hidden" name="condition" value={f.condition} />}
      {f.sort !== DEFAULT_SORT && <input type="hidden" name="sort" value={f.sort} />}
      <FlairButton type="submit" className={styles.searchBtn}>
        {t('listings.search')}
      </FlairButton>
    </form>
  );
}
