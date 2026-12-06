'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import FlairButton from '@bikia/ui/FlairButton';
import s from './LoginGate.module.css';

const BODY_KEY = { favorite: 'auth.gate.favorite', create: 'auth.gate.create', buy: 'auth.gate.buy', inspect: 'auth.gate.inspect', bid: 'auth.gate.bid', generic: 'auth.gate.generic' };
const CLOSE_MS = 200;

const Ctx = createContext(null);

export function useLoginGate() {
  return useContext(Ctx);
}

export function LoginGateProvider({ authenticated = false, children }) {
  const { t } = usePreferences();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [kind, setKind] = useState('generic');
  const panelRef = useRef(null);
  const closeTimer = useRef(0);

  const requireLogin = useCallback(
    (next = 'generic') => {
      if (authenticated || Boolean(getSessionUser())) return true;
      setKind(next);
      setLeaving(false);
      setOpen(true);
      return false;
    },
    [authenticated],
  );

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

  const next = pathname && !pathname.startsWith('/login') ? pathname : '/dashboard';
  const value = useMemo(() => ({ requireLogin }), [requireLogin]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {open && (
        <div className={s.overlay} data-leave={leaving || undefined} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className={s.panel} ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="login-gate-title" aria-describedby="login-gate-body">
            <button type="button" className={s.close} aria-label={t('auth.gate.close')} onClick={close}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <span className={s.icon} aria-hidden>
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10.5" width="16" height="10" rx="3" />
                <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
                <circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <h2 id="login-gate-title">{t('auth.gate.title')}</h2>
            <p id="login-gate-body">{t(BODY_KEY[kind] ?? BODY_KEY.generic)}</p>
            <div className={s.actions}>
              <FlairButton href={`/login?next=${encodeURIComponent(next)}`} className={s.signIn} onClick={close}>
                {t('login.submit')}
              </FlairButton>
              <FlairButton type="button" className={s.later} onClick={close}>
                {t('auth.gate.later')}
              </FlairButton>
            </div>
            <Link href="/register" className={s.register} onClick={close}>
              {t('auth.gate.register')}
            </Link>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
