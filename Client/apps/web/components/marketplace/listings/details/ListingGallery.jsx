'use client';

import { useCallback, useEffect, useState } from 'react';
import styles from './ListingDetails.module.css';

function Chevron({ direction }) {
  const path = direction === 'previous' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6';
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function getCircularOffset(index, active, count) {
  let diff = index - active;
  if (count >= 3) {
    const half = Math.floor(count / 2);
    if (diff > half) diff -= count;
    if (diff < -half) diff += count;
  }
  return diff;
}

export default function ListingGallery({ images, title, labels }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = images.length;
  const active = count ? ((index % count) + count) % count : 0;
  const multiple = count > 1;

  const go = useCallback(
    (step) => {
      setIndex((current) => (current + step + count) % count);
    },
    [count]
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.overflow = overflow;
    };
  }, [open, go]);

  if (!count) {
    return <div className={styles.galleryEmpty}>{labels.noImage}</div>;
  }

  return (
    <div className={styles.gallery}>
      <div className={styles.coverflowStage}>
        <div className={styles.coverflowTrack}>
          {images.map((image, idx) => {
            const offset = getCircularOffset(idx, active, count);
            const abs = Math.abs(offset);
            const isCenter = offset === 0;
            const visible = abs <= 2;
            const translateX = offset * 42;
            const scale = isCenter ? 1 : abs === 1 ? 0.85 : 0.72;
            const zIndex = 30 - abs * 10;
            const brightness = isCenter ? 1 : abs === 1 ? 0.78 : 0.58;

            const cardStyle = {
              transform: `translate(-50%, -50%) translateX(${translateX}%) scale(${scale})`,
              zIndex,
              opacity: visible ? 1 : 0,
              filter: `brightness(${brightness})`,
              pointerEvents: visible ? 'auto' : 'none',
            };

            return (
              <button key={`${image}-${idx}`} type="button" className={`${styles.coverflowCard} ${isCenter ? styles.coverflowCardActive : ''}`} style={cardStyle} aria-label={`${title} ${idx + 1}`} aria-pressed={isCenter} onClick={() => (isCenter ? setOpen(true) : setIndex(idx))}>
                <img className={styles.coverflowImage} src={image} alt={`${title} ${idx + 1}`} loading={abs <= 1 ? 'eager' : 'lazy'} />
              </button>
            );
          })}
        </div>

        {multiple && (
          <>
            <button type="button" className={`${styles.arrow} ${styles.arrowPrev}`} onClick={() => go(-1)} aria-label={labels.previous}>
              <Chevron direction="previous" />
            </button>
            <button type="button" className={`${styles.arrow} ${styles.arrowNext}`} onClick={() => go(1)} aria-label={labels.next}>
              <Chevron direction="next" />
            </button>
            <span className={styles.stageCount} aria-live="polite">
              {active + 1} / {count}
            </span>
          </>
        )}
      </div>

      {open && (
        <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <img className={styles.lightboxImage} src={images[active]} alt={`${title} ${active + 1}`} />
          <button type="button" className={styles.lightboxClose} onClick={() => setOpen(false)} aria-label={labels.close}>
            <CloseIcon />
          </button>
          {multiple && (
            <>
              <button type="button" className={`${styles.arrow} ${styles.arrowPrev}`} onClick={() => go(-1)} aria-label={labels.previous}>
                <Chevron direction="previous" />
              </button>
              <button type="button" className={`${styles.arrow} ${styles.arrowNext}`} onClick={() => go(1)} aria-label={labels.next}>
                <Chevron direction="next" />
              </button>
              <span className={styles.stageCount}>{`${active + 1} / ${count}`}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
