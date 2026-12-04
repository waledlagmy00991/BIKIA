'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ensureAccessToken } from '@/api/client';
import { getSession } from '@/api/auth';
import { getSessionUser } from '@/lib/auth/client';
import { DIRS } from '@bikia/i18n/config';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './SiteTour.module.css';

const STORAGE_KEY = 'bikia_site_tour_done';
const ROLE_STORAGE_KEY = 'bikia_site_tour_last_role';
const SKIP_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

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

function resolveTourRole(roles = []) {
  const normalized = (Array.isArray(roles) ? roles : [roles])
    .map((role) => String(role ?? '').trim().toUpperCase())
    .filter(Boolean);
  if (normalized.some((role) => ['OWNER', 'OWNER_COMPANY', 'COMPANY_OWNER'].includes(role))) return 'OWNER';
  if (normalized.some((role) => ['ADMIN', 'ADMIN_COMPANY', 'COMPANY_ADMIN'].includes(role))) return 'ADMIN';
  if (normalized.includes('SELLER') && normalized.includes('BUYER')) return 'SELLER_BUYER';
  if (normalized.includes('SELLER')) return 'SELLER';
  if (normalized.includes('BUYER')) return 'BUYER';
  return normalized[0] ?? '';
}

function roleStorageKey(userId) {
  return `${ROLE_STORAGE_KEY}:${userId}`;
}

function doneStorageKey(userId, role) {
  return `${STORAGE_KEY}:${userId}:${role}`;
}

export default function SiteTour() {
  const pathname = usePathname();
  const { lang, t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [account, setAccount] = useState(null);

  const shouldSkip = SKIP_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const finish = useCallback(() => {
    setOpen(false);
    if (!account) return;
    try {
      window.localStorage.setItem(doneStorageKey(account.userId, account.role), '1');
      window.localStorage.setItem(roleStorageKey(account.userId), account.role);
    } catch {}
  }, [account]);

  useEffect(() => {
    let alive = true;
    const syncAccount = async () => {
      await ensureAccessToken();
      if (!alive) return;
      let user = getSessionUser();
      if (user) {
        try {
          const response = await getSession();
          const currentUser = response?.data?.user ?? response?.data;
          if (currentUser?.id) user = { userId: currentUser.id, roles: currentUser.roles ?? user.roles };
        } catch {}
      }
      if (!alive) return;
      const userId = String(user?.userId ?? user?.id ?? '');
      const role = resolveTourRole(user?.roles);
      if (!userId || !role) {
        setAccount(null);
        setOpen(false);
        return;
      }
      const next = { userId, role };
      setAccount((current) => current?.userId === userId && current?.role === role ? current : next);
    };
    syncAccount();
    window.addEventListener('bikia-auth-change', syncAccount);
    window.addEventListener('storage', syncAccount);
    return () => {
      alive = false;
      window.removeEventListener('bikia-auth-change', syncAccount);
      window.removeEventListener('storage', syncAccount);
    };
  }, []);

  useEffect(() => {
    if (!account || shouldSkip) return undefined;
    const completedKey = doneStorageKey(account.userId, account.role);
    const lastRoleKey = roleStorageKey(account.userId);
    let completed = false;
    let previousRole = null;
    try {
      completed = window.localStorage.getItem(completedKey) === '1';
      previousRole = window.localStorage.getItem(lastRoleKey);
      if (completed && (!previousRole || previousRole === account.role)) {
        window.localStorage.setItem(lastRoleKey, account.role);
        return undefined;
      }
    } catch {
      return undefined;
    }
    setOpen(false);
    const timer = window.setTimeout(() => {
      setStepIndex(0);
      setOpen(true);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [account, shouldSkip]);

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
  const roleKey = {
    OWNER: 'dash.permissions.owner',
    ADMIN: 'dash.permissions.admin',
    SELLER: 'dash.permissions.seller',
    BUYER: 'dash.permissions.buyer',
  }[account?.role];
  const roleText = account?.role === 'SELLER_BUYER'
    ? `${t('dash.permissions.seller')} · ${t('dash.permissions.buyer')}`
    : roleKey ? t(roleKey) : account?.role ?? '';
  const bodyText = t(`tour.${current.id}.body`).replace('{role}', roleText);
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
