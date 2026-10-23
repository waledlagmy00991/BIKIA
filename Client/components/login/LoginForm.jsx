'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { loginSchema } from '@/lib/auth/auth-schema';
import { signIn } from '@/lib/auth/auth-service';
import { setFocus } from '@/lib/animation/scene-state';
import FlairButton from '@/components/ui/FlairButton';

/* start constants */

const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';
const EMPTY = { email: '', password: '', remember: false };
/* end constants */

/* start component */

/**
 * The sign-in form. It is rendered in two places: inside the 3D container (on the open door) and in the flat layout on
 * phones. `onAuthenticated` runs after a successful sign-in so the page can play its exit animation and go to the dashboard.
 * `onNavigate` is only passed inside the 3D scene: it lets the "Create Account" and "Forgot password" links turn the container
 * instead of loading a new page. Without it they are ordinary links.
 */
export default function LoginForm({ onAuthenticated, onNavigate }) {
  // in the 3D scene these links turn the container instead of loading a page; modified clicks (new tab etc.) still follow the href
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
  /* end state */

  // start blank
  useEffect(() => { setV(EMPTY); setTouched({}); setSubmitted(false); }, []);

  // The same schema the API uses, so the browser and the server agree. Errors appear once a field is left (or a submit was attempted).
  const local = useMemo(() => { const r = loginSchema.safeParse(v); const out = {}; if (!r.success) for (const i of r.error.issues) { const k = i.path[0]; out[k] ??= i.message; } return out; }, [v]);
  const shownError = (k) => errors[k] ?? (touched[k] || submitted ? local[k] : undefined);
  const blurField = (k) => () => setTouched((p) => ({ ...p, [k]: true }));

  // arriving from a completed password reset (/login?reset=1): confirm it. The login screen can remount while it picks its layout,
  // so the address bar is only tidied once the person interacts (dismissNotice), not on first read.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reset') === '1') setNotice('Password updated. Sign in with your new password.');
  }, []);
  const dismissNotice = () => { setNotice(null); if (window.location.search) window.history.replaceState(null, '', window.location.pathname); };

  /* start submit */
  async function submit(e) {
    e.preventDefault();
    if (busy) return; // no double submissions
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
    const res = await signIn(parsed.data);
    if (res.ok) { setV(EMPTY); setStatus('success'); onAuthenticated(); } // exit animation trigger
    else { setStatus('idle'); setFormError(res.error); passRef.current?.select(); }
  }
  /* end submit */

  /* start render */
  return (
    <form onSubmit={submit} noValidate className="lf" aria-labelledby={`${id}-h`} aria-busy={status === 'loading'}
      onFocus={() => setFocus(1)} onBlur={() => setFocus(0)}>
      {/* start heading + error */}
      <h2 id={`${id}-h`}>Welcome Back</h2>
      <p className={`lf-sub ${notice ? 'is-ok' : ''} ${formError ? 'has-alert' : ''}`} role={notice ? 'status' : undefined}>{notice ?? 'Sign in to access your marketplace.'}</p>

      <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>
      {/* end heading + error */}

      {/* start email */}
      <div className="lf-field">
        <label htmlFor={`${id}-e`}>Email</label>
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
        <label htmlFor={`${id}-p`}>Password</label>
        <div className="lf-pw">
          <span className="lf-ic" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
          </span>
          <input ref={passRef} id={`${id}-p`} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" disabled={busy}
            readOnly={editing !== 'password'} onFocus={() => setEditing('password')} onBlur={blurField('password')}
            value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} aria-invalid={!!shownError('password')} aria-describedby={shownError('password') ? `${id}-pe` : undefined} />
          <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
        </div>
        {/* the error line is always present so showing a message never shifts the fields around it */}
        <span id={`${id}-pe`} className="lf-err" aria-live="polite">{shownError('password') ?? '\u00a0'}</span>
      </div>
      {/* end password */}

      {/* start remember + forgot */}
      <div className="lf-row">
        <label className="lf-check"><input type="checkbox" checked={v.remember} disabled={busy} onChange={(e) => setV({ ...v, remember: e.target.checked })} /> Remember me</label>
        <a href="/forgot-password" onClick={nav('forgot')}>Forgot password?</a>
      </div>
      {/* end remember + forgot */}

      {/* start actions */}
      <FlairButton type="submit" className="lf-submit" disabled={busy}>
        {status === 'loading' ? <><span className="spin" aria-hidden /> Signing in…</> : status === 'success' ? 'Access granted' : 'Sign In'}
      </FlairButton>

      <p className="lf-signup">New to Bikia? <a href="/register" onClick={nav('register')}>Create Account</a></p>

      {GOOGLE && (
        <FlairButton type="button" className="lf-google" disabled={busy} onClick={() => setFormError('Google sign-in is enabled but its provider route is not implemented yet.')}>
          Continue with Google
        </FlairButton>
      )}
      {/* end actions */}
    </form>
  );
  /* end render */
}
/* end component */
