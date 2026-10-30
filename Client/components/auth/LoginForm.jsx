'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { loginSchema } from '@/lib/auth/auth-schema';
import { signIn } from '@/lib/auth/auth-service';
import { translate } from '@/lib/i18n/dictionaries';
import { DIRS } from '@/lib/i18n/config';
import { setFocus } from '@/lib/animation/scene-state';
import FlairButton from '@/components/ui/FlairButton';

/* start constants */

const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';
const EMPTY = { email: '', password: '', remember: false };
// the shared schema's (English) messages -> translation keys, so the schema and API stay untouched
const SCHEMA_KEYS = {
  'Enter your email address.': 'login.err.emailRequired',
  'Enter a valid email address.': 'login.err.emailInvalid',
  'Enter your password.': 'login.err.passRequired',
  'Use at least 8 characters.': 'login.err.passShort',
};
/* end constants */

/* start component */

/** The sign-in form, for the 3D container and the flat phone layout. `onAuthenticated` runs
 * after sign-in; `onNavigate` (3D only) turns the container instead of loading a new page. */
export default function LoginForm({ onAuthenticated, onNavigate, lang = 'en' }) {
  // `lang` arrives as a prop: in the 3D scene this form lives in a separate React root (drei <Html>),
  // where the preferences context is not available.
  const t = (key) => translate(lang, key);
  const dir = DIRS[lang] ?? 'ltr';
  // in the 3D scene these links turn the container instead of loading a page; modified clicks
  // (new tab etc.) still follow the href
  const nav = (to) => onNavigate
    ? (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); onNavigate(to); }
    : undefined;
  /* start state */
  const id = useId();
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState(null);
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState('idle');
  const [notice, setNotice] = useState(null);
  // readOnly until tapped (blocks autofill)
  const [editing, setEditing] = useState(null);
  const emailRef = useRef(null), passRef = useRef(null);
  const busy = status !== 'idle';
  const inFlight = useRef(false); // synchronous guard: two quick submits can't both start a request
  /* end state */

  useEffect(() => { setV(EMPTY); setTouched({}); setSubmitted(false); }, []);

  // Same schema the API uses, so browser and server agree.
  // Errors appear once a field is left or submit was attempted.
  const local = useMemo(() => { const r = loginSchema.safeParse(v); const out = {}; if (!r.success) for (const i of r.error.issues) { const k = i.path[0]; out[k] ??= i.message; } return out; }, [v]);
  // English keeps the schema's own text; other languages look the message up
  const msg = (m) => (m && lang !== 'en' && SCHEMA_KEYS[m] ? t(SCHEMA_KEYS[m]) : m);
  const shownError = (k) => msg(errors[k] ?? (touched[k] || submitted ? local[k] : undefined));
  // sign-in failures: English shows the server's text as before; other languages map the failure kind
  const authMessage = (res) => lang === 'en' ? res.error
    : res.network ? t('login.err.network')
    : res.status === 401 ? t('login.err.invalid')
    : res.status === 501 ? t('login.err.notConfigured')
    : res.status === 502 ? t('login.err.unavailable')
    : t('login.err.generic');
  const blurField = (k) => () => setTouched((p) => ({ ...p, [k]: true }));

  // From a completed password reset (/login?reset=1): confirm it. The screen can remount while
  // it picks its layout, so the address bar is only tidied on interaction (dismissNotice).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reset') === '1') setNotice(true);
  }, []);
  const dismissNotice = () => { setNotice(null); if (window.location.search) window.history.replaceState(null, '', window.location.pathname); };

  /* start submit */
  async function submit(e) {
    e.preventDefault();
    if (busy || inFlight.current) return; // no double submissions
    dismissNotice();
    setSubmitted(true);
    const parsed = loginSchema.safeParse(v);
    if (!parsed.success) {
      const f = {};
      for (const i of parsed.error.issues) { const k = i.path[0]; f[k] ??= i.message; }
      setErrors(f); setFormError(null);
      (f.email ? emailRef : passRef).current?.focus();
      return;
    }
    setErrors({}); setFormError(null); setStatus('loading');
    inFlight.current = true;
    const res = await signIn(parsed.data);
    // The typed values stay in place on success and on failure. (They used to be reset here on
    // success while `submitted` was still true, which blanked the fields and flashed the
    // "Enter your email / password" errors during the exit animation.)
    if (res.ok) { setStatus('success'); onAuthenticated(); } // exit animation trigger; the page unmounts on navigation
    else { inFlight.current = false; setStatus('idle'); setFormError(authMessage(res)); passRef.current?.select(); }
  }
  /* end submit */

  /* start render */
  return (
    <form onSubmit={submit} noValidate className="lf" dir={dir} lang={lang} aria-labelledby={`${id}-h`} aria-busy={status === 'loading'}
      onFocus={() => setFocus(1)} onBlur={() => setFocus(0)}>
      {/* start heading + error */}
      <h2 id={`${id}-h`}>{t('login.title')}</h2>
      <p className={`lf-sub ${notice ? 'is-ok' : ''} ${formError ? 'has-alert' : ''}`} role={notice ? 'status' : undefined}>{notice ? t('login.resetDone') : t('login.sub')}</p>

      <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>
      {/* end heading + error */}

      {/* start email */}
      <div className="lf-field">
        <label htmlFor={`${id}-e`}>{t('login.email')}</label>
        <div className="lf-input">
          <span className="lf-ic" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
          </span>
          <input ref={emailRef} id={`${id}-e`} type="email" autoComplete="email" inputMode="email" placeholder="demo@example.com" disabled={busy}
            readOnly={editing !== 'email'} onFocus={() => setEditing('email')} onBlur={blurField('email')}
            value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} aria-invalid={!!shownError('email')} aria-describedby={shownError('email') ? `${id}-ee` : undefined} />
        </div>
        {/* the error line is always present so showing a message never shifts the fields around it */}
        <span id={`${id}-ee`} className="lf-err" aria-live="polite">{shownError('email') ?? '\u00a0'}</span>
      </div>
      {/* end email */}

      {/* start password */}
      <div className="lf-field">
        <label htmlFor={`${id}-p`}>{t('login.password')}</label>
        <div className="lf-pw">
          <span className="lf-ic" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
          </span>
          <input ref={passRef} id={`${id}-p`} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" disabled={busy}
            readOnly={editing !== 'password'} onFocus={() => setEditing('password')} onBlur={blurField('password')}
            value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} aria-invalid={!!shownError('password')} aria-describedby={shownError('password') ? `${id}-pe` : undefined} />
          <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? t('login.hideLabel') : t('login.showLabel')}>{show ? t('login.hide') : t('login.show')}</button>
        </div>
        {/* the error line is always present so showing a message never shifts the fields around it */}
        <span id={`${id}-pe`} className="lf-err" aria-live="polite">{shownError('password') ?? '\u00a0'}</span>
      </div>
      {/* end password */}

      {/* start remember + forgot */}
      <div className="lf-row">
        <label className="lf-check"><input type="checkbox" checked={v.remember} disabled={busy} onChange={(e) => setV({ ...v, remember: e.target.checked })} /> {t('login.remember')}</label>
        <a href="/forgot-password" onClick={nav('forgot')}>{t('login.forgot')}</a>
      </div>
      {/* end remember + forgot */}

      {/* start actions */}
      <FlairButton type="submit" className="lf-submit" disabled={busy}>
        {status === 'loading' ? <><span className="spin" aria-hidden /> {t('login.loading')}</> : status === 'success' ? t('login.success') : t('login.submit')}
      </FlairButton>

      <p className="lf-signup">{t('login.newTo')} <a href="/register" onClick={nav('register')}>{t('login.create')}</a></p>

      {GOOGLE && (
        <FlairButton type="button" className="lf-google" disabled={busy} onClick={() => setFormError(t('login.googleSoon'))}>
          {t('login.google')}
        </FlairButton>
      )}
      {/* end actions */}
    </form>
  );
  /* end render */
}
/* end component */
