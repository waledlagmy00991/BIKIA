'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Icon } from '@/components/navbar/Icons';
import './live-notifications.css';

export const LIVE_TYPES = {
  success: { icon: 'check', duration: 4000 },
  error: { icon: 'alert', duration: 6500 },
  warning: { icon: 'alert', duration: 5000 },
  info: { icon: 'bell', duration: 4500 },
  message: { icon: 'chat', duration: 5000 },
  bid: { icon: 'auctions', duration: 6000 },
  order: { icon: 'package', duration: 6000 },
  payment: { icon: 'money', duration: 6000 },
};

const WARNING_ICON = 'alert';

export default function LiveToast({ id, type = 'info', title, message, action, duration, onDismiss }) {
  const cfg = LIVE_TYPES[type] ?? LIVE_TYPES.info;
  const total = duration ?? cfg.duration;
  const timerRef = useRef(null);
  const endRef = useRef(0);
  const remainingRef = useRef(total);
  const pausedRef = useRef(false);

  const dismiss = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    toast.dismiss(id);
    onDismiss?.();
  };

  const startTimer = (ms) => {
    endRef.current = Date.now() + ms;
    timerRef.current = setTimeout(dismiss, ms);
  };

  useEffect(() => {
    startTimer(total);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pause = () => {
    if (pausedRef.current) return;
    pausedRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    remainingRef.current = Math.max(0, endRef.current - Date.now());
  };

  const resume = () => {
    if (!pausedRef.current) return;
    pausedRef.current = false;
    if (remainingRef.current > 0) startTimer(remainingRef.current);
  };

  const iconName = type === 'warning' ? WARNING_ICON : cfg.icon;
  const hasAction = Boolean(action?.label && (action.url || action.onClick));

  const actionContent = hasAction ? (
    action.url?.startsWith('/') ? (
      <Link className="ln-action" href={action.url} onClick={() => { action.onClick?.(); }}>
        {action.label}
      </Link>
    ) : action.url ? (
      <a className="ln-action" href={action.url} target="_blank" rel="noreferrer" onClick={() => { action.onClick?.(); }}>
        {action.label}
      </a>
    ) : (
      <button type="button" className="ln-action" onClick={() => { action.onClick?.(); }}>
        {action.label}
      </button>
    )
  ) : null;

  return (
    <div
      className={`ln-toast ln-${type}`}
      role="status"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <span className="ln-icon" aria-hidden="true">
        <Icon name={iconName} size={18} />
      </span>
      <div className="ln-body">
        {title ? <b className="ln-title">{title}</b> : null}
        {message ? <span className="ln-text">{message}</span> : null}
        {actionContent}
      </div>
      <button type="button" className="ln-close" onClick={dismiss} aria-label="Close">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <span className="ln-progress" aria-hidden="true" style={{ animationDuration: `${total}ms` }} />
    </div>
  );
}
