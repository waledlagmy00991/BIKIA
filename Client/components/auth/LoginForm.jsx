'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { firstErrors, loginSchema } from '@/lib/auth/auth-schema';
import { signIn } from '@/lib/auth/auth-service';
import { translate } from '@/lib/i18n/dictionaries';
import { localizeMessage } from '@/lib/i18n/auth-messages';
import { DIRS } from '@/lib/i18n/config';
import { setFocus } from '@/lib/animation/scene-state';
import FlairButton from '@/components/ui/FlairButton';
import { FIELD_ICONS, Icon, isModifiedClick } from './fields';

/* start constants */

const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';
const EMPTY = { email: '', password: '', remember: false };
/* end constants */

/* start component */

/** The sign-in form for the 3D container and the flat layout. `onAuthenticated` runs after
 * sign-in; `onNavigate` (3D only) turns the container instead of loading a page. */
export default function LoginForm({ onAuthenticated, onNavigate, lang = 'en' }) {
  // lang comes as a prop: the 3D scene renders this form outside the preferences context
  const dir = DIRS[lang] ?? 'ltr';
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
  const inFlight = useRef(false); // synchronous guard: two quick submits can't both start a request
  const busy = status !== 'idle'; // derived from `status`: it must stay after the hooks
  /* end state */

  // /login?reset=1 confirms the reset; the URL is tidied on the next interaction
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reset') === '1') setNotice(true);
  }, []);
  // same schema as the API; errors appear after a field is left or on submit
  const local = useMemo(() => { const r = loginSchema.safeParse(v); return r.success ? {} : firstErrors(r.error.issues); }, [v]);

  const t = (key) => translate(lang, key);
  // in the 3D scene links turn the container; modified clicks still follow the href
  const nav = (to) => onNavigate
    ? (e) => { if (isModifiedClick(e)) return; e.preventDefault(); onNavigate(to); }
    : undefined;
  // English keeps the schema's own text; other languages look the message up
  const msg = (m) => localizeMessage(lang, m);
  const shownError = (k) => msg(errors[k] ?? (touched[k] || submitted ? local[k] : undefined));
  // sign-in failures: English shows the server's text as before; other languages map the failure kind
  const authMessage = (res) => lang === 'en' ? res.error
    : res.network ? t('auth.err.network')
    : res.status === 401 ? t('login.err.invalid')
    : res.status === 501 ? t('login.err.notConfigured')
    : res.status === 502 ? t('login.err.unavailable')
    : t('auth.err.generic');
  const blurField = (k) => () => setTouched((p) => ({ ...p, [k]: true }));
  const dismissNotice = () => { setNotice(null); if (window.location.search) window.history.replaceState(null, '', window.location.pathname); };

  /* start submit */
  async function submit(e) {
    e.preventDefault();
    if (busy || inFlight.current) return; // no double submissions
    dismissNotice();
    setSubmitted(true);
    const parsed = loginSchema.safeParse(v);
    if (!parsed.success) {
      setErrors(firstErrors(parsed.error.issues)); setFormError(null);
      (f.email ? emailRef : passRef).current?.focus();
      return;
    }
    setErrors({}); setFormError(null); setStatus('loading');
    inFlight.current = true;
    const res = await signIn(parsed.data);
    // keep the typed values: resetting them flashed validation errors during the exit animation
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
          <Icon>{FIELD_ICONS.mail}</Icon>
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
          <Icon>{FIELD_ICONS.lock}</Icon>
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
