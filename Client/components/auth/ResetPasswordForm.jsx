'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { resetSchema } from '@/lib/auth/auth-schema';
import { resetPassword } from '@/lib/auth/auth-service';
import FlairButton from '@/components/ui/FlairButton';
import { AlertIcon, BackLink, backClick, CheckIcon, PasswordField } from './fields';

// the order focus jumps to the first invalid field
const ORDER = ['password', 'confirmPassword'];

/* The emailed link is read once and kept in memory: the address bar is cleaned right away, but this
   form can remount (the 3D container swaps to the flat card) and sees no URL; a later link wins. */
let linked = null;
const readLinkToken = () => {
  const t = new URLSearchParams(window.location.search).get('token');
  if (t) linked = t;
  return linked;
};

/** The page from the reset-email link, laid out like ForgotPasswordForm. The token is read once,
    kept only in memory, removed from the address bar, and never logged; the server validates it. */
export default function ResetPasswordForm({ onBack }) {
  const id = useId();
  // read from the e-mailed link once, then removed from the address bar/history
  const [token, setToken] = useState(null);
  const [checked, setChecked] = useState(false);
  const [v, setV] = useState({ password: '', confirmPassword: '' });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState({});
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | loading | done | invalid
  const refs = { password: useRef(null), confirmPassword: useRef(null) };
  const doneRef = useRef(null);
  const busy = status === 'loading';

  // Runs once in the browser: take the token out of the URL, then replace the URL
  // so it stays out of history and screenshots.
  useEffect(() => {
    const t = readLinkToken();
    if (t) { setToken(t); window.history.replaceState(null, '', window.location.pathname); }
    setChecked(true);
  }, []);

  const local = useMemo(() => {
    const r = resetSchema.safeParse({ token: token ?? 'x'.repeat(32), ...v });
    const out = {};
    if (!r.success) for (const i of r.error.issues) { const k = i.path[0]; if (ORDER.includes(k)) out[k] ??= i.message; }
    if (!v.confirmPassword && !submitted) delete out.confirmPassword;
    return out;
  }, [v, token, submitted]);

  const shown = (k) => server[k] ?? (touched[k] || submitted ? local[k] : undefined);
  const set = (k) => (val) => { setV((p) => ({ ...p, [k]: val })); setServer((p) => ({ ...p, [k]: undefined })); setFormError(null); };
  const blur = (k) => () => setTouched((p) => ({ ...p, [k]: true }));
  // the link is spent (used or refused), so it must not be handed out again by a later remount
  const dropToken = () => { linked = null; setToken(null); };

  async function submit(e) {
    e.preventDefault();
    if (busy || !token) return;
    setSubmitted(true);
    const bad = ORDER.find((k) => local[k]);
    if (bad) { refs[bad].current?.focus(); return; }
    setFormError(null); setStatus('loading');
    const r = await resetPassword({ token, ...v });
    if (r.ok) { dropToken(); setV({ password: '', confirmPassword: '' }); setStatus('done'); setTimeout(() => doneRef.current?.focus(), 0); return; }
    // The link is expired, used or wrong: show the "link not valid" screen, not a field error.
    if (r.code === 'INVALID_TOKEN') { dropToken(); setStatus('invalid'); setTimeout(() => doneRef.current?.focus(), 0); return; }
    setStatus('idle');
    const f = r.fields ?? {};
    setServer(f);
    const first = ORDER.find((k) => f[k]);
    if (first) refs[first].current?.focus(); else setFormError(r.error);
  }

  if (!checked) return <div className="lf lf-done"><div className="lf-wait"><span className="spin" aria-hidden /></div></div>;

  if (status === 'done') {
    return (
      <div className="lf lf-done" role="status">
        <div className="lf-done-ic"><CheckIcon /></div>
        <h2 ref={doneRef} tabIndex={-1}>Password updated</h2>
        <p className="lf-sub">Your password has been changed. Sign in with your new password.</p>
        <div className="lf-actions"><FlairButton href="/login?reset=1" className="lf-submit" onClick={backClick(onBack)}>Back to sign in</FlairButton></div>
      </div>
    );
  }

  if (status === 'invalid' || !token) {
    return (
      <div className="lf lf-done" role="alert">
        <div className="lf-done-ic is-warn"><AlertIcon /></div>
        <h2 ref={doneRef} tabIndex={-1}>Link not valid</h2>
        <p className="lf-sub">This reset link is invalid, has expired, or has already been used. Request a new one to continue. If you opened it from your email, use the link in the message again.</p>
        <div className="lf-actions">
          <FlairButton href="/forgot-password" className="lf-submit">Request a new link</FlairButton>
          <Link href="/login" className="lf-linkbtn">Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="lf" aria-labelledby={`${id}-h`} aria-busy={busy}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>Set a new password</h2>
          <p className="lf-sub">Choose a new password for your account.</p>
        </div>
        <p className="lf-signup">Remembered it? <BackLink onBack={onBack}>Back to sign in</BackLink></p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>

        <PasswordField id={`${id}-p`} label="New password" value={v.password} onChange={set('password')} onBlur={blur('password')} error={shown('password')} disabled={busy} inputRef={refs.password} autoComplete="new-password" rules />
        <PasswordField id={`${id}-c`} label="Confirm new password" value={v.confirmPassword} onChange={set('confirmPassword')} onBlur={blur('confirmPassword')} error={shown('confirmPassword')} disabled={busy} inputRef={refs.confirmPassword} autoComplete="new-password" />

        <FlairButton type="submit" className="lf-submit lf-gap" disabled={busy}>
          {busy ? <><span className="spin" aria-hidden /> Updating…</> : 'Update Password'}
        </FlairButton>
      </div>
    </form>
  );
}
