'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './LoginGate.module.css';

const CLOSE_MS = 200;
const VERIFY_HREF = '/dashboard?section=verification';

const Ctx = createContext(null);

export function useVerificationGate() {
  return useContext(Ctx);
}

export function VerificationGateProvider({ children }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const panelRef = useRef(null);
  const closeTimer = useRef(0);

  const requireVerification = useCallback(() => {
    setLeaving(false);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setLeaving(false);
    }, CLOSE_MS);
  }, [leaving]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const panel = panelRef.current;
    panel?.querySelector('a[href]')?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusables = [...panel.querySelectorAll('a[href], button:not(:disabled)')];
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, close]);

  const value = useMemo(() => ({ requireVerification }), [requireVerification]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {open && (
        <div className={s.overlay} data-leave={leaving || undefined} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className={s.panel} ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="verify-gate-title" aria-describedby="verify-gate-body">
            <button type="button" className={s.close} aria-label={t('auth.gate.close')} onClick={close}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <span className={s.icon} aria-hidden>
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
                <path d="M9.5 12l2 2 3.5-3.5" />
              </svg>
            </span>
            <h2 id="verify-gate-title">{t('auth.verifyGate.title')}</h2>
            <p id="verify-gate-body">{t('auth.verifyGate.body')}</p>
            <div className={s.actions}>
              <FlairButton href={VERIFY_HREF} className={s.signIn} onClick={close}>
                {t('auth.verifyGate.go')}
              </FlairButton>
              <FlairButton type="button" className={s.later} onClick={close}>
                {t('auth.gate.later')}
              </FlairButton>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
