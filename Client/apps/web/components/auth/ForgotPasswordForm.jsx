'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { forgotSchema } from '@/lib/auth/auth-schema';
import { requestPasswordReset } from '@/lib/auth/auth-service';
import { translate } from '@bikia/i18n/dictionaries';
import { localizeMessage } from '@bikia/i18n/auth-messages';
import { DIRS } from '@bikia/i18n/config';
import FlairButton from '@bikia/ui/FlairButton';
import { BackLink, backClick, EmailField, MailIcon } from './Fields';

export default function ForgotPasswordForm({ onBack, lang = 'en' }) {
  const dir = DIRS[lang] ?? 'ltr';
  const id = useId();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const emailRef = useRef(null);
  const doneRef = useRef(null);
  const busy = status === 'loading';

  const cooling = cooldown > 0;
  useEffect(() => {
    if (!cooling) return undefined;
    const timer = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooling]);

  const local = useMemo(() => {
    const r = forgotSchema.safeParse({ email });
    return r.success ? undefined : localizeMessage(lang, r.error.issues[0]?.message);
  }, [email, lang]);

  const t = (key) => translate(lang, key);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setTouched(true);

    if (local) {
      emailRef.current?.focus();
      return;
    }

    setFormError(null);
    setStatus('loading');
    const r = await requestPasswordReset({ email });

    if (r.ok) {
      setStatus('sent');
      setCooldown(30);
      setTimeout(() => doneRef.current?.focus(), 0);
      return;
    }

    setStatus('idle');
    if (r.fields?.email) {
      setFormError(localizeMessage(lang, r.fields.email));
      emailRef.current?.focus();
    } else {
      setFormError(localizeMessage(lang, r.error));
    }
  }

  if (status === 'sent') {
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="status">
        <div className="lf-done-ic">
          <MailIcon />
        </div>
        <h2 ref={doneRef} tabIndex={-1}>
          {t('forgot.sentTitle')}
        </h2>
        <p className="lf-sub">
          {t('forgot.sentText1')} <b>{email.trim()}</b>
          {lang === 'ar' ? '، ' : ', '}
          {t('forgot.sentText2')}
        </p>
        {formError && <p className="lf-alert" role="alert">{formError}</p>}
        <div className="lf-actions">
          <FlairButton href="/login" className="lf-submit" onClick={backClick(onBack)}>
            {t('auth.backToSignIn')}
          </FlairButton>
          <div className="lf-resend-row">
            <button
              type="button"
              className="lf-linkbtn"
              disabled={cooldown > 0 || resending}
              onClick={async () => {
                if (cooldown > 0 || resending) return;
                setResending(true);
                setFormError(null);
                const r = await requestPasswordReset({ email });
                setResending(false);
                setCooldown(30);
                if (!r.ok) setFormError(localizeMessage(lang, r.error));
              }}
            >
              {resending
                ? t('forgot.sending')
                : cooldown > 0
                  ? `${t('forgot.resendIn')} ${cooldown}s`
                  : t('forgot.resend')}
            </button>
            <button type="button" className="lf-linkbtn" onClick={() => { setStatus('idle'); setEmail(''); setTouched(false); setCooldown(0); setFormError(null); }}>
              {t('forgot.otherEmail')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="lf" dir={dir} lang={lang} aria-labelledby={`${id}-h`} aria-busy={busy}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>{t('forgot.title')}</h2>
          <p className="lf-sub">{t('forgot.sub')}</p>
        </div>
        <p className="lf-signup">
          {t('forgot.remembered')} <BackLink onBack={onBack}>{t('auth.backToSignIn')}</BackLink>
        </p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>
          {formError}
        </div>

        <EmailField id={`${id}-e`} label={t('forgot.email')} value={email} onChange={(v) => { setEmail(v); setFormError(null); }} onBlur={() => setTouched(true)} error={touched ? local : undefined} disabled={busy} inputRef={emailRef} />

        <FlairButton type="submit" className="lf-submit lf-gap" disabled={busy}>
          {busy ? (
            <>
              <span className="spin" aria-hidden /> {t('forgot.sending')}
            </>
          ) : (
            t('forgot.send')
          )}
        </FlairButton>
      </div>
    </form>
  );
}
