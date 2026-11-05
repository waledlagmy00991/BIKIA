'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { PASSWORD_RULES } from '@/lib/auth/auth-schema';
import { DIAL_CODES } from '@/lib/auth/dial-codes';

/* Shared field building blocks for the account forms; they reuse the sign-in markup so every form looks the same. */

/** Wraps an inline SVG so it sits inside the input's left edge. It is decorative, so it is hidden from screen readers. */
const Icon = ({ children }) => (
  <span className="lf-ic" aria-hidden>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  </span>
);

/** The reserved error line under a field, kept in place even when empty so a message never shifts the layout. */
const FieldError = ({ id, error }) => (
  <span id={`${id}-err`} className={error ? 'lf-err' : 'lf-err is-empty'} aria-live="polite" title={error || undefined}>{error ?? '\u00a0'}</span>
);

/** An email input. `hint` is optional helper text that disappears when there is an error to show instead. */
export function EmailField({ id, label, value, onChange, onBlur, error, disabled, inputRef, hint, name = 'email' }) {
  const desc = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="lf-field">
      <label htmlFor={id}>{label}</label>
      <div className="lf-input">
        <Icon><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></Icon>
        <input ref={inputRef} id={id} name={name} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
          placeholder="you@company.com" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={desc} />
      </div>
      {error ? (
        <span id={`${id}-err`} className="lf-err" aria-live="polite" title={error}>{error}</span>
      ) : hint ? (
        <span id={`${id}-hint`} className="lf-hint">{hint}</span>
      ) : (
        <span className="lf-err is-empty" aria-hidden>{'\u00a0'}</span>
      )}
    </div>
  );
}

/** Small outline icons for the registration fields (same stroke style as the existing e-mail and lock icons). */
const FIELD_ICONS = {
  company: <><path d="M3 21h18" /><path d="M5 21V7l8-4v18" /><path d="M19 21V11l-6-4" /><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  role: <><path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /><path d="M16 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" /><path d="M2 21a6 6 0 0 1 12 0" /><path d="M15 21a5 5 0 0 1 7 0" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
  globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  road: <><path d="M4 20 8 4M20 20 16 4" /><path d="M12 5v2M12 11v2M12 17v2" /></>,
};

/** A plain labelled text input with an icon, used for company, name and phone fields. */
export function TextField({ id, label, value, onChange, onBlur, error, disabled, inputRef, name, icon = 'user', type = 'text', inputMode, autoComplete, placeholder, autoCapitalize }) {
  return (
    <div className="lf-field">
      <label htmlFor={id}>{label}</label>
      <div className="lf-input">
        <Icon>{FIELD_ICONS[icon]}</Icon>
        <input ref={inputRef} id={id} name={name} type={type} inputMode={inputMode} autoComplete={autoComplete} autoCapitalize={autoCapitalize}
          placeholder={placeholder} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

// the longest matching dial code wins, so "+2010..." splits into "+20" + "10..." (not "+2")
const splitPhone = (value) => {
  const text = String(value ?? '').trim();
  const m = text.match(/^\+(\d+)/);
  if (!m) return { dial: '+20', rest: text.replace(/^[+\s]*/, '') };
  const digits = m[1];
  const dial = DIAL_CODES.map((d) => d.code).filter((c) => digits.startsWith(c.slice(1))).sort((a, b) => b.length - a.length)[0] ?? '+20';
  return { dial, rest: digits.slice(dial.length - 1) };
};

/** A phone input with a searchable country-code button on the left; the value is always "+<code><digits>". */
export function PhoneField({ id, label, value, onChange, onBlur, error, disabled, inputRef }) {
  const { dial, rest } = splitPhone(value);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef(null);
  const search = useRef(null);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return DIAL_CODES;
    return DIAL_CODES.filter((d) => d.name.toLowerCase().includes(t) || d.code.includes(t));
  }, [q]);

  // close on an outside click; focus the search box as soon as the list opens
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    search.current?.focus();
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const pick = (code) => { onChange(`${code}${rest}`); setOpen(false); setQ(''); };
  const typeNum = (e) => onChange(`${dial}${e.target.value.replace(/[^\d\s().-]/g, '')}`);
  const selected = DIAL_CODES.find((d) => d.code === dial) ?? { name: 'Egypt', code: dial };

  return (
    <div className="lf-field">
      <label htmlFor={`${id}-n`}>{label}</label>
      <div className="lf-input lf-phone" ref={box}>
        <button type="button" className="lf-dial" disabled={disabled} onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox" aria-expanded={open} aria-label={`Country code: ${selected.name} ${selected.code}`}>
          <span>{selected.code}</span>
          <span className="lf-dial-caret" aria-hidden>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </button>
        <input ref={inputRef} id={`${id}-n`} name="tel" type="tel" inputMode="tel" autoComplete="tel" placeholder="100 123 4567"
          disabled={disabled} value={rest} onChange={typeNum} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />

        {open && (
          <div className="lf-country">
            <input ref={search} type="text" className="lf-country-search" placeholder="Search country or code…" value={q}
              onChange={(e) => setQ(e.target.value)} autoComplete="off" />
            <ul className="lf-country-list" role="listbox">
              {results.length === 0 && <li className="lf-country-empty">No country found.</li>}
              {results.map((d) => (
                <li key={`${d.name}-${d.code}`} role="option" aria-selected={d.code === dial} tabIndex={0}
                  className={d.code === dial ? 'is-active' : ''}
                  onClick={() => pick(d.code)} onKeyDown={(e) => { if (e.key === 'Enter') pick(d.code); }}>
                  <span>{d.name}</span><span className="lf-country-code">{d.code}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

/** A labelled multi-line text input, used for the company description. */
export function TextAreaField({ id, label, value, onChange, onBlur, error, disabled, inputRef, name, rows = 3, placeholder }) {
  return (
    <div className="lf-field">
      <label htmlFor={id}>{label}</label>
      <textarea ref={inputRef} id={id} name={name} rows={rows} placeholder={placeholder} disabled={disabled} value={value}
        onChange={(e) => onChange(e.target.value)} onBlur={onBlur} className="lf-textarea"
        aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
      <FieldError id={id} error={error} />
    </div>
  );
}

/** A labelled dropdown with an icon, used for the account type (buyer / seller). `options` is a list of { value, label }. */
export function SelectField({ id, label, value, onChange, onBlur, error, disabled, inputRef, name, icon = 'user', options, placeholder }) {
  return (
    <div className="lf-field">
      <label htmlFor={id}>{label}</label>
      <div className="lf-input lf-select">
        <Icon>{FIELD_ICONS[icon]}</Icon>
        <select ref={inputRef} id={id} name={name} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} data-empty={value ? undefined : ''}>
          {placeholder && <option value="" disabled>{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="lf-select-caret" aria-hidden>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

/** A password input with a Show/Hide toggle and, when `rules` is set, a live checklist of the requirements. */
export function PasswordField({ id, label, value, onChange, onBlur, error, disabled, inputRef, autoComplete, rules }) {
  const [show, setShow] = useState(false);
  // aria-describedby ties the input to its error and its rules, so screen readers read them with the field
  const desc = [error && `${id}-err`, rules && `${id}-rules`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="lf-field">
      <label htmlFor={id}>{label}</label>
      <div className="lf-pw">
        <Icon><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Icon>
        <input ref={inputRef} id={id} name={autoComplete === 'new-password' ? 'new-password' : 'password'} type={show ? 'text' : 'password'} autoComplete={autoComplete}
          placeholder="••••••••" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={desc} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
      </div>
      {rules && (
        <ul id={`${id}-rules`} className="lf-rules" aria-label="Password requirements">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return <li key={r.id} className={ok ? 'ok' : ''}>{r.label}<span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span></li>;
          })}
        </ul>
      )}
      <FieldError id={id} error={error} />
    </div>
  );
}

export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
);
export const MailIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
);
export const AlertIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
);
export const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
);

/** "Back to sign in": a plain anchor with `onBack` inside the 3D scene, otherwise a normal Next Link. */
export const backClick = (onBack) => onBack
  ? (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); onBack(); }
  : undefined;

export function BackLink({ onBack, children }) {
  return onBack ? <a href="/login" onClick={backClick(onBack)}>{children}</a> : <Link href="/login">{children}</Link>;
}
