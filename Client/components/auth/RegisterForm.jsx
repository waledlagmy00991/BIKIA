'use client';
import { useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ACCOUNT_FIELDS, ACCOUNT_TYPES, COMPANY_FIELDS, firstErrors, registerSchema } from '@/lib/auth/auth-schema';
import { registerAccount } from '@/lib/auth/auth-service';
import { translate } from '@/lib/i18n/dictionaries';
import { localizeFields, localizeMessage } from '@/lib/i18n/auth-messages';
import { DIRS } from '@/lib/i18n/config';
import FlairButton from '@/components/ui/FlairButton';
import { BackLink, backClick, CheckIcon, EmailField, MailIcon, PasswordField, PhoneField, SelectField, TextAreaField, TextField } from './fields';

const EMPTY = {
  firstName: '', lastName: '', email: '', accountType: '', phone: '', password: '', confirmPassword: '',
  companyName: '', companyEmail: '', companyPhone: '', country: '', city: '', street: '', description: '',
};

/** The page version of the form: after a successful sign-up it redirects with the Next router.
 * push + refresh so the root layout re-reads the session cookie (Navbar shows the profile menu). */
export default function RegisterForm({ lang = 'en', onBack }) {
  const router = useRouter();
  return <RegisterFormBody lang={lang} onBack={onBack} onDone={() => { router.push('/dashboard'); router.refresh(); }} />;
}

/** The form itself (no router hooks, so it runs inside the 3D scene too). */
export function RegisterFormBody({ onDone, onBack, lang = 'en' }) {
  const dir = DIRS[lang] ?? 'ltr';
  // plain translate (not `t`, which is declared with the functions below)
  const typeOptions = ACCOUNT_TYPES.map((o) => ({ value: o.value, label: translate(lang, `register.type.${o.value}`) }));
  // one useRef per field, declared with the hooks below (same call order every render)
  const refs = {
    firstName: useRef(null), lastName: useRef(null), email: useRef(null), accountType: useRef(null), phone: useRef(null),
    password: useRef(null), confirmPassword: useRef(null), companyName: useRef(null), companyEmail: useRef(null),
    companyPhone: useRef(null), country: useRef(null), city: useRef(null), street: useRef(null), description: useRef(null),
  };
  const id = useId();
  const [v, setV] = useState(EMPTY);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({});    // fields the person has already left, so we don't nag about untouched ones
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState({});      // errors that came back from the API (e.g. "email already exists")
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle');  // idle | loading | created | verify
  const doneRef = useRef(null);
  const busy = status !== 'idle'; // derived from `status`: it must stay after the hooks

  // The same schema the API route uses, so the browser and the server always agree on what is valid.
  const local = useMemo(() => {
    const r = registerSchema.safeParse(v);
    const relevant = step === 1 ? ACCOUNT_FIELDS : COMPANY_FIELDS;
    const out = r.success ? {} : firstErrors(r.error.issues, relevant);
    // confirm is only required once a password is typed
    if (step === 1 && !v.confirmPassword && !submitted && !v.password) delete out.confirmPassword;
    return out;
  }, [v, submitted, step]);

  const t = (key) => translate(lang, key);
  // server error first, then local errors once the field was visited
  const shown = (k) => localizeMessage(lang, server[k] ?? ((touched[k] || submitted || (k === 'confirmPassword' && v.password)) ? local[k] : undefined));
  const set = (k) => (val) => { setV((p) => ({ ...p, [k]: val })); setServer((p) => ({ ...p, [k]: undefined })); setFormError(null); };
  const blur = (k) => () => setTouched((p) => ({ ...p, [k]: true }));
  const field = (k) => ({ value: v[k], onChange: set(k), onBlur: blur(k), error: shown(k), disabled: busy, inputRef: refs[k] });

  function next(e) {
    e.preventDefault();
    const bad = ACCOUNT_FIELDS.find((k) => local[k]);
    if (bad) { setSubmitted(true); refs[bad].current?.focus(); return; } // don't move on while the first step is invalid
    setFormError(null);
    setSubmitted(false);
    setTouched({});
    setServer({});
    setStep(2);
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return; // no double submissions
    setSubmitted(true);
    const bad = COMPANY_FIELDS.find((k) => local[k]);
    if (bad) { refs[bad].current?.focus(); return; } // invalid: do not send anything, jump to the first problem

    setFormError(null); setStatus('loading');
    const r = await registerAccount(v);
    if (r.ok) {
      if (r.next === 'verify') { setStatus('verify'); setTimeout(() => doneRef.current?.focus(), 0); return; }
      setStatus('created');
      setTimeout(onDone, 900); // let the "Account created" message register before moving on
      return;
    }
    // field errors go next to their field; anything else goes above the form
    setStatus('idle');
    const f = r.fields ?? {};
    setServer(localizeFields(lang, f));
    // jump to the problem: on step 1 it may need us to go back a step first
    const back = ACCOUNT_FIELDS.find((k) => f[k]);
    const here = COMPANY_FIELDS.find((k) => f[k]);
    if (back) { setStep(1); refs[back].current?.focus(); } else if (here) refs[here].current?.focus(); else setFormError(localizeMessage(lang, r.error));
  }

  if (status === 'created' || status === 'verify') {
    const verify = status === 'verify';
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="status">
        <div className="lf-done-ic">{verify ? <MailIcon /> : <CheckIcon />}</div>
        <h2 ref={doneRef} tabIndex={-1}>{verify ? t('register.verifyTitle') : t('register.createdTitle')}</h2>
        <p className="lf-sub">{verify ? <>{t('register.verifyText1')} <b>{v.email}</b>. {t('register.verifyText2')}</> : t('register.createdText')}</p>
        {verify ? <div className="lf-actions"><FlairButton href="/login" className="lf-submit" onClick={backClick(onBack)}>{t('auth.backToSignIn')}</FlairButton></div> : <div className="lf-wait"><span className="spin" aria-hidden /></div>}
      </div>
    );
  }

  // The fields are written in reading/tab order; the stylesheet decides the layout.
  return (
    <form onSubmit={step === 1 ? next : submit} noValidate className="lf lf-register" dir={dir} lang={lang} aria-labelledby={`${id}-h`} aria-busy={status === 'loading'}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>{step === 1 ? t('register.title') : t('register.companyTitle')}</h2>
          <p className="lf-sub">{step === 1 ? <>{t('register.sub1')}<br />{t('register.sub2')}</> : t('register.companySub')}</p>
        </div>
        <p className="lf-signup">{t('register.haveAccount')} <BackLink onBack={onBack}>{t('auth.signIn')}</BackLink></p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>

        {step === 1 ? (
          <>
            <TextField id={`${id}-fn`} name="given-name" label={t('register.firstName')} icon="user" placeholder={t('register.ph.firstName')} autoComplete="given-name" autoCapitalize="words" lang={lang} {...field('firstName')} />
            <TextField id={`${id}-ln`} name="family-name" label={t('register.lastName')} icon="user" placeholder={t('register.ph.lastName')} autoComplete="family-name" autoCapitalize="words" lang={lang} {...field('lastName')} />
            <PhoneField id={`${id}-ph`} label={t('register.phone')} lang={lang} {...field('phone')} />
            <SelectField id={`${id}-at`} name="account-type" label={t('register.accountType')} icon="role" placeholder={t('register.selectType')} options={typeOptions} lang={lang} {...field('accountType')} />
            <EmailField id={`${id}-e`} label={t('register.email')} {...field('email')} />
            <div className="lf-pw-pair">
              <PasswordField id={`${id}-p`} label={t('register.password')} autoComplete="new-password" rules lang={lang} {...field('password')} />
              <PasswordField id={`${id}-c`} label={t('register.confirmPassword')} autoComplete="new-password" lang={lang} {...field('confirmPassword')} />
            </div>

            <FlairButton type="submit" className="lf-submit">{t('register.next')}</FlairButton>
          </>
        ) : (
          <>
            <TextField id={`${id}-co`} name="organization" label={t('register.companyName')} icon="company" placeholder={t('register.ph.companyName')} autoComplete="organization" autoCapitalize="words" lang={lang} {...field('companyName')} />
            <PhoneField id={`${id}-cp`} label={t('register.companyPhone')} lang={lang} {...field('companyPhone')} />
            <EmailField id={`${id}-ce`} name="company-email" label={t('register.companyEmail')} {...field('companyEmail')} />
            <TextField id={`${id}-cy`} name="country-name" label={t('register.country')} icon="globe" placeholder={t('register.ph.country')} autoComplete="country-name" autoCapitalize="words" lang={lang} {...field('country')} />
            <TextField id={`${id}-ci`} name="address-level2" label={t('register.city')} icon="pin" placeholder={t('register.ph.city')} autoComplete="address-level2" autoCapitalize="words" lang={lang} {...field('city')} />
            <TextField id={`${id}-st`} name="address-line1" label={t('register.street')} icon="road" placeholder={t('register.ph.street')} autoComplete="address-line1" autoCapitalize="words" lang={lang} {...field('street')} />
            <TextAreaField id={`${id}-de`} name="description" label={t('register.description')} placeholder={t('register.ph.description')} {...field('description')} />

            <div className="lf-step-actions">
              <FlairButton type="button" className="lf-submit lf-back" onClick={() => { setFormError(null); setStep(1); }} disabled={busy}>{t('register.back')}</FlairButton>
              <FlairButton type="submit" className="lf-submit" disabled={busy}>
                {status === 'loading' ? <><span className="spin" aria-hidden /> {t('register.creating')}</> : t('register.create')}
              </FlairButton>
            </div>
          </>
        )}
      </div>
    </form>
  );
}
