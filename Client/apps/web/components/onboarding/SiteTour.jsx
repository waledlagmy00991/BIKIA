'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { DIRS } from '@bikia/i18n/config';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './SiteTour.module.css';

const STORAGE_KEY = 'bikia_site_tour_done';
const SKIP_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/dashboard'];

const STEPS = [
  { id: 'welcome', target: null },
  { id: 'listings', target: '[data-tour="nav-listings"]' },
  { id: 'auctions', target: '[data-tour="nav-auctions"]' },
  { id: 'about', target: '[data-tour="nav-about"]' },
  { id: 'controls', target: '[data-tour="nav-controls"]' },
  { id: 'account', target: '[data-tour="nav-account"]' },
];

function isVisible(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function computeCardPosition(rect) {
  if (typeof window === 'undefined') return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  if (!rect) {
    return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardWidth = Math.min(370, vw - 32);
  const placeBelow = rect.bottom + 230 < vh;
  const top = placeBelow ? Math.round(rect.bottom + 14) : Math.max(16, Math.round(rect.top - 220));
  const rawLeft = rect.left + rect.width / 2 - cardWidth / 2;
  const left = Math.round(Math.max(16, Math.min(rawLeft, vw - cardWidth - 16)));
  return { top: `${top}px`, left: `${left}px`, transform: 'none' };
}

export default function SiteTour() {
  const pathname = usePathname();
  const { lang, t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState(null);

  const shouldSkip = SKIP_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const finish = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
    }
  }, []);

  useEffect(() => {
    if (shouldSkip) return undefined;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '1') return undefined;
    } catch {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setStepIndex(0);
      setOpen(true);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [shouldSkip]);

  useEffect(() => {
    if (!open) return undefined;
    const step = STEPS[stepIndex];
    const updateRect = () => {
      if (!step?.target) {
        setRect(null);
        return;
      }
      const el = document.querySelector(step.target);
      if (!isVisible(el)) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      setRect({
        top: Math.max(4, box.top - 6),
        left: Math.max(4, box.left - 6),
        width: box.width + 12,
        height: box.height + 12,
        bottom: box.bottom + 6,
      });
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [open, stepIndex]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, finish]);

  if (!open || shouldSkip) return null;

  const current = STEPS[stepIndex];
  const locale = lang === 'ar' ? 'ar' : 'en';
  const titleText = t(`tour.${current.id}.title`);
  const bodyText = t(`tour.${current.id}.body`);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;
  const cardStyle = computeCardPosition(rect);

  return (
    <div className={styles.overlay} dir={DIRS[locale]} lang={locale} role="dialog" aria-modal="true" aria-label={titleText}>
      {!rect && <div className={styles.backdrop} onClick={finish} />}
      {rect && (
        <div
          className={styles.spotlight}
          style={{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` }}
        />
      )}
      <div className={styles.card} style={cardStyle}>
        <div className={styles.head}>
          <span className={styles.badge}>
            {stepIndex + 1} / {STEPS.length}
          </span>
          <button type="button" className={styles.skipTop} onClick={finish}>
            {t('tour.skip')}
          </button>
        </div>
        <h2 className={styles.title}>{titleText}</h2>
        <p className={styles.body}>{bodyText}</p>
        <div className={styles.actions}>
          <div />
          <div className={styles.navBtns}>
            {!isFirst && (
              <button type="button" className={styles.btnSecondary} onClick={() => setStepIndex((i) => i - 1)}>
                {t('tour.back')}
              </button>
            )}
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => (isLast ? finish() : setStepIndex((i) => i + 1))}
            >
              {isLast ? t('tour.done') : t('tour.next')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
