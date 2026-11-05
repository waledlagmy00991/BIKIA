'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { firstErrors, resetSchema } from '@/lib/auth/auth-schema';
import { resetPassword } from '@/lib/auth/auth-service';
import { translate } from '@/lib/i18n/dictionaries';
import { localizeFields, localizeMessage } from '@/lib/i18n/auth-messages';
import { DIRS } from '@/lib/i18n/config';
import FlairButton from '@/components/ui/FlairButton';
import { AlertIcon, BackLink, backClick, CheckIcon, PasswordField } from './fields';

// the order focus jumps to the first invalid field
const ORDER = ['password', 'confirmPassword'];

/* the emailed token stays in memory, because the form can remount after the URL is cleaned */
let linked = null;
const readLinkToken = () => {
  const t = new URLSearchParams(window.location.search).get('token');
  if (t) linked = t;
  return linked;
};

/** The reset-password screen; the token is kept in memory and validated by the server. */
export default function ResetPasswordForm({ onBack, lang = 'en' }) {
  const dir = DIRS[lang] ?? 'ltr';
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
  const busy = status === 'loading'; // derived from `status`: it must stay after the hooks

  // take the token out of the URL so it stays out of history
  useEffect(() => {
    const t = readLinkToken();
    if (t) { setToken(t); window.history.replaceState(null, '', window.location.pathname); }
    setChecked(true);
  }, []);

  const local = useMemo(() => {
    const r = resetSchema.safeParse({ token: token ?? 'x'.repeat(32), ...v });
    const out = r.success ? {} : firstErrors(r.error.issues, ORDER);
    if (!v.confirmPassword && !submitted) delete out.confirmPassword;
    return out;
  }, [v, token, submitted]);

  const t = (key) => translate(lang, key);
  const shown = (k) => localizeMessage(lang, server[k] ?? ((touched[k] || submitted) ? local[k] : undefined));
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
    // expired, used or wrong link: show the "link not valid" screen, not a field error
    if (r.code === 'INVALID_TOKEN') { dropToken(); setStatus('invalid'); setTimeout(() => doneRef.current?.focus(), 0); return; }
    setStatus('idle');
    const f = r.fields ?? {};
    setServer(localizeFields(lang, f));
    const first = ORDER.find((k) => f[k]);
    if (first) refs[first].current?.focus(); else setFormError(localizeMessage(lang, r.error));
  }

  if (!checked) return <div className="lf lf-done" dir={dir} lang={lang}><div className="lf-wait"><span className="spin" aria-hidden /></div></div>;

  if (status === 'done') {
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="status">
        <div className="lf-done-ic"><CheckIcon /></div>
        <h2 ref={doneRef} tabIndex={-1}>{t('reset.doneTitle')}</h2>
        <p className="lf-sub">{t('reset.doneText')}</p>
        <div className="lf-actions"><FlairButton href="/login?reset=1" className="lf-submit" onClick={backClick(onBack)}>{t('auth.backToSignIn')}</FlairButton></div>
      </div>
    );
  }

  if (status === 'invalid' || !token) {
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="alert">
        <div className="lf-done-ic is-warn"><AlertIcon /></div>
        <h2 ref={doneRef} tabIndex={-1}>{t('reset.invalidTitle')}</h2>
        <p className="lf-sub">{t('reset.invalidText')}</p>
        <div className="lf-actions">
          <FlairButton href="/forgot-password" className="lf-submit">{t('reset.requestNew')}</FlairButton>
          <Link href="/login" className="lf-linkbtn">{t('auth.backToSignIn')}</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="lf" dir={dir} lang={lang} aria-labelledby={`${id}-h`} aria-busy={busy}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>{t('reset.title')}</h2>
          <p className="lf-sub">{t('reset.sub')}</p>
        </div>
        <p className="lf-signup">{t('forgot.remembered')} <BackLink onBack={onBack}>{t('auth.backToSignIn')}</BackLink></p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>

        <PasswordField id={`${id}-p`} label={t('reset.newPassword')} value={v.password} onChange={set('password')} onBlur={blur('password')} error={shown('password')} disabled={busy} inputRef={refs.password} autoComplete="new-password" rules lang={lang} />
        <PasswordField id={`${id}-c`} label={t('reset.confirmNew')} value={v.confirmPassword} onChange={set('confirmPassword')} onBlur={blur('confirmPassword')} error={shown('confirmPassword')} disabled={busy} inputRef={refs.confirmPassword} autoComplete="new-password" lang={lang} />

        <FlairButton type="submit" className="lf-submit lf-gap" disabled={busy}>
          {busy ? <><span className="spin" aria-hidden /> {t('reset.updating')}</> : t('reset.update')}
        </FlairButton>
      </div>
    </form>
  );
}
