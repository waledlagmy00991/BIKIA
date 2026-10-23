'use client';
import { useId, useMemo, useRef, useState } from 'react';
import { forgotSchema } from '@/lib/auth/auth-schema';
import { requestPasswordReset } from '@/lib/auth/auth-service';
import FlairButton from '@/components/ui/FlairButton';
import { BackLink, backClick, EmailField, MailIcon } from './fields';

/**
 * Asks for the email address and requests a reset link. Whatever happens to the address, the confirmation screen says the same
 * thing ("if an account exists..."), so this form cannot be used to find out who has an account.
 * `onBack` is given when the form lives inside the 3D scene (see fields.jsx, BackLink).
 */
export default function ForgotPasswordForm({ onBack }) {
  const id = useId();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | loading | sent
  const emailRef = useRef(null), doneRef = useRef(null);
  const busy = status === 'loading';

  const local = useMemo(() => {
    const r = forgotSchema.safeParse({ email });
    return r.success ? undefined : r.error.issues[0]?.message;
  }, [email]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return; // ignore a second click while the request is running
    setTouched(true);
    if (local) { emailRef.current?.focus(); return; }
    setFormError(null); setStatus('loading');
    const r = await requestPasswordReset({ email });
    if (r.ok) { setStatus('sent'); setTimeout(() => doneRef.current?.focus(), 0); return; }
    setStatus('idle');
    if (r.fields?.email) { setFormError(null); emailRef.current?.focus(); } else setFormError(r.error);
  }

  if (status === 'sent') {
    return (
      <div className="lf lf-done" role="status">
        <div className="lf-done-ic"><MailIcon /></div>
        <h2 ref={doneRef} tabIndex={-1}>Check your email</h2>
        {/* deliberately the same wording whether or not the address has an account */}
        <p className="lf-sub">If an account exists for <b>{email.trim()}</b>, we&apos;ve sent a link to reset your password. The link works once and expires soon, so use it right away. Check your spam folder if it doesn&apos;t arrive.</p>
        <div className="lf-actions">
          <FlairButton href="/login" className="lf-submit" onClick={backClick(onBack)}>Back to sign in</FlairButton>
          <button type="button" className="lf-linkbtn" onClick={() => { setStatus('idle'); setEmail(''); setTouched(false); }}>Use a different email</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="lf" aria-labelledby={`${id}-h`} aria-busy={busy}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>Forgot Password?</h2>
          <p className="lf-sub">Enter the email you registered with and we&apos;ll send you a link to reset your password.</p>
        </div>
        <p className="lf-signup">Remembered it? <BackLink onBack={onBack}>Back to sign in</BackLink></p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>

        <EmailField id={`${id}-e`} label="Email" value={email} onChange={(v) => { setEmail(v); setFormError(null); }} onBlur={() => setTouched(true)} error={touched ? local : undefined} disabled={busy} inputRef={emailRef} />

        <FlairButton type="submit" className="lf-submit lf-gap" disabled={busy}>
          {busy ? <><span className="spin" aria-hidden /> Sending…</> : 'Send Reset Link'}
        </FlairButton>
      </div>
    </form>
  );
}
