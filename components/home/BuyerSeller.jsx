'use client';
import { useRef, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import HomeIcon from './homeIcons';
import styles from './BuyerSeller.module.css';

/* start config */
// Step copy lives in lib/i18n/dictionaries.js ('h.bs.*'). Add or reorder steps here.
const ROLES = {
  buyer: { icon: 'search', steps: [{ id: 'b1', icon: 'search' }, { id: 'b2', icon: 'weight' }, { id: 'b3', icon: 'truck' }] },
  seller: { icon: 'upload', steps: [{ id: 's1', icon: 'upload' }, { id: 's2', icon: 'users' }, { id: 's3', icon: 'check' }] },
};
const ORDER = ['buyer', 'seller'];
/* end config */

/**
 * Interactive Buyer / Seller explainer. A two-option tab control swaps between two step lists: the Buyer steps slide in from the
 * side, the Seller steps rise up (different motion, same timing). Both panels share one grid cell, so the height never jumps and
 * the hidden panel is removed from the accessibility tree. `images` holds the picture path (or null) for each role: see
 * BuyerSellerSection in HomeSections.jsx for how the files are found. Motion is CSS only and switched off for reduced motion.
 */
export default function BuyerSeller({ images }) {
  const { t } = usePreferences();
  const [role, setRole] = useState('buyer');
  const tabs = useRef({});

  const onKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 'buyer' : e.key === 'End' ? 'seller' : role === 'buyer' ? 'seller' : 'buyer';
    setRole(next);
    tabs.current[next]?.focus();
  };

  return (
    <div className={styles.wrap} data-role={role}>
      <div className={styles.left}>
        <p className={styles.eyebrow}>{t('h.bs.eyebrow')}</p>
        <h2 className={styles.title}>{t('h.bs.title')}</h2>
        <p className={styles.intro}>{t('h.bs.intro')}</p>

        <div className={styles.tabs} role="tablist" aria-label={t('h.bs.tabs')} style={{ '--i': ORDER.indexOf(role) }} onKeyDown={onKeyDown}>
          <span className={styles.thumb} aria-hidden />
          {ORDER.map((r) => (
            <button
              key={r}
              ref={(el) => { tabs.current[r] = el; }}
              type="button"
              role="tab"
              id={`bs-tab-${r}`}
              aria-selected={role === r}
              aria-controls={`bs-panel-${r}`}
              tabIndex={role === r ? 0 : -1}
              className={styles.tab}
              onClick={() => setRole(r)}
            >
              <HomeIcon name={ROLES[r].icon} size={18} />{t(`h.bs.${r}`)}
            </button>
          ))}
        </div>

        {/* both panels sit in the same grid cell: the taller one sets the height, so switching never shifts the page */}
        <div className={styles.panels}>
          {ORDER.map((r) => (
            <ol
              key={r}
              id={`bs-panel-${r}`}
              role="tabpanel"
              aria-labelledby={`bs-tab-${r}`}
              className={`${styles.panel} ${r === 'buyer' ? styles.fromSide : styles.fromBelow}`}
              data-active={role === r || undefined}
            >
              {ROLES[r].steps.map((s, i) => (
                <li key={s.id} className={styles.step} style={{ '--n': i }}>
                  <span className={styles.num}>0{i + 1}</span>
                  <span className={styles.stepIcon}><HomeIcon name={s.icon} size={22} /></span>
                  <span className={styles.stepText}>
                    <b>{t(`h.bs.${s.id}.title`)}</b>
                    <span>{t(`h.bs.${s.id}.text`)}</span>
                  </span>
                </li>
              ))}
            </ol>
          ))}
        </div>
        <p className={styles.note}>{t('h.bs.note')}</p>
      </div>

      {/* the two role images side by side; the selected role is in focus, the other one steps back */}
      <div className={styles.visuals}>
        {ORDER.map((r) => (
          <figure key={r} className={styles.shot} data-active={role === r || undefined} data-role={r}>
            {images[r] ? (
              <img src={images[r]} alt="" loading="lazy" decoding="async" />
            ) : (
              <span className={styles.shotFallback} aria-hidden><HomeIcon name={ROLES[r].icon} size={44} /></span>
            )}
            <figcaption>{t(`h.bs.${r}`)}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
