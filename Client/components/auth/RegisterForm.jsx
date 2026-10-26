'use client';
import { useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ACCOUNT_FIELDS, ACCOUNT_TYPES, COMPANY_FIELDS, registerSchema } from '@/lib/auth/auth-schema';
import { registerAccount } from '@/lib/auth/auth-service';
import FlairButton from '@/components/ui/FlairButton';
import { BackLink, backClick, CheckIcon, EmailField, MailIcon, PasswordField, PhoneField, SelectField, TextAreaField, TextField } from './fields';

const EMPTY = {
  firstName: '', lastName: '', email: '', accountType: '', phone: '', password: '', confirmPassword: '',
  companyName: '', companyEmail: '', companyPhone: '', country: '', city: '', street: '', description: '',
};

/** The page version of the form: after a successful sign-up it redirects with the Next router. */
export default function RegisterForm() {
  const router = useRouter();
  return <RegisterFormBody onDone={() => router.push('/dashboard')} />;
}

/** The form itself (no router hooks, so it also runs inside the 3D scene):
 * personal details first, then company details. */
export function RegisterFormBody({ onDone, onBack }) {
  const id = useId();
  const [v, setV] = useState(EMPTY);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({});    // fields the person has already left, so we don't nag about untouched ones
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState({});      // errors that came back from the API (e.g. "email already exists")
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle');  // idle | loading | created | verify
  const refs = {
    firstName: useRef(null), lastName: useRef(null), email: useRef(null), accountType: useRef(null), phone: useRef(null),
    password: useRef(null), confirmPassword: useRef(null), companyName: useRef(null), companyEmail: useRef(null),
    companyPhone: useRef(null), country: useRef(null), city: useRef(null), street: useRef(null), description: useRef(null),
  };
  const doneRef = useRef(null);
  const busy = status !== 'idle';

  // The same schema the API route uses, so the browser and the server always agree on what is valid.
  const local = useMemo(() => {
    const r = registerSchema.safeParse(v);
    const out = {};
    const relevant = step === 1 ? ACCOUNT_FIELDS : COMPANY_FIELDS;
    if (!r.success) for (const i of r.error.issues) { const k = i.path[0]; if (relevant.includes(k)) out[k] ??= i.message; }
    // the confirmation is only "missing" before anything is typed;
    // once a password exists it is required and must match
    if (step === 1 && !v.confirmPassword && !submitted && !v.password) delete out.confirmPassword;
    return out;
  }, [v, submitted, step]);

  // Server error first, then a local one once the field was visited (or on submit); the
  // confirmation goes live once a password is typed.
  const shown = (k) => server[k] ?? ((touched[k] || submitted || (k === 'confirmPassword' && v.password)) ? local[k] : undefined);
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
    // Not created. Field-level problems go next to their field;
    // anything else becomes a message above the form.
    setStatus('idle');
    const f = r.fields ?? {};
    setServer(f);
    // jump to the problem: on step 1 it may need us to go back a step first
    const back = ACCOUNT_FIELDS.find((k) => f[k]);
    const here = COMPANY_FIELDS.find((k) => f[k]);
    if (back) { setStep(1); refs[back].current?.focus(); } else if (here) refs[here].current?.focus(); else setFormError(r.error);
  }

  if (status === 'created' || status === 'verify') {
    const verify = status === 'verify';
    return (
      <div className="lf lf-done" role="status">
        <div className="lf-done-ic">{verify ? <MailIcon /> : <CheckIcon />}</div>
        <h2 ref={doneRef} tabIndex={-1}>{verify ? 'Check your email' : 'Account created'}</h2>
        <p className="lf-sub">{verify ? <>We created your account and sent a verification message to <b>{v.email}</b>. Confirm your email, then sign in.</> : 'Welcome to Bikia. Taking you to your workspace…'}</p>
        {verify ? <div className="lf-actions"><FlairButton href="/login" className="lf-submit" onClick={backClick(onBack)}>Back to sign in</FlairButton></div> : <div className="lf-wait"><span className="spin" aria-hidden /></div>}
      </div>
    );
  }

  // The fields are written in reading/tab order; the stylesheet decides the layout.
  return (
    <form onSubmit={step === 1 ? next : submit} noValidate className="lf lf-register" aria-labelledby={`${id}-h`} aria-busy={status === 'loading'}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>{step === 1 ? <>Create Account</> : 'Company details'}</h2>
          <p className="lf-sub">{step === 1 ? <>Join our circular<br />economy marketplace.</> : 'Tell us about your company.'}</p>
        </div>
        <p className="lf-signup">Already have an account? <BackLink onBack={onBack}>Sign in</BackLink></p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>{formError}</div>

        {step === 1 ? (
          <>
            <TextField id={`${id}-fn`} name="given-name" label="First Name" icon="user" placeholder="Malak" autoComplete="given-name" autoCapitalize="words" {...field('firstName')} />
            <TextField id={`${id}-ln`} name="family-name" label="Last Name" icon="user" placeholder="Hany" autoComplete="family-name" autoCapitalize="words" {...field('lastName')} />
            <PhoneField id={`${id}-ph`} label="Phone Number" {...field('phone')} />
            <SelectField id={`${id}-at`} name="account-type" label="I am a" icon="role" placeholder="Select buyer or seller" options={ACCOUNT_TYPES} {...field('accountType')} />
            <EmailField id={`${id}-e`} label="Email Address" {...field('email')} />
            <div className="lf-pw-pair">
              <PasswordField id={`${id}-p`} label="Password" autoComplete="new-password" rules {...field('password')} />
              <PasswordField id={`${id}-c`} label="Confirm Password" autoComplete="new-password" {...field('confirmPassword')} />
            </div>

            <FlairButton type="submit" className="lf-submit">Next</FlairButton>
          </>
        ) : (
          <>
            <TextField id={`${id}-co`} name="organization" label="Company Name" icon="company" placeholder="Enter company name" autoComplete="organization" autoCapitalize="words" {...field('companyName')} />
            <PhoneField id={`${id}-cp`} label="Company Phone" {...field('companyPhone')} />
            <EmailField id={`${id}-ce`} name="company-email" label="Company Email" {...field('companyEmail')} />
            <TextField id={`${id}-cy`} name="country-name" label="Country" icon="globe" placeholder="Egypt" autoComplete="country-name" autoCapitalize="words" {...field('country')} />
            <TextField id={`${id}-ci`} name="address-level2" label="City" icon="pin" placeholder="Alexandria" autoComplete="address-level2" autoCapitalize="words" {...field('city')} />
            <TextField id={`${id}-st`} name="address-line1" label="Street (optional)" icon="road" placeholder="12 Industrial Rd" autoComplete="address-line1" autoCapitalize="words" {...field('street')} />
            <TextAreaField id={`${id}-de`} name="description" label="Description (optional)" placeholder="What your company does, the materials you trade…" {...field('description')} />

            <div className="lf-step-actions">
              <FlairButton type="button" className="lf-submit lf-back" onClick={() => { setFormError(null); setStep(1); }} disabled={busy}>Back</FlairButton>
              <FlairButton type="submit" className="lf-submit" disabled={busy}>
                {status === 'loading' ? <><span className="spin" aria-hidden /> Creating account…</> : 'Create Account'}
              </FlairButton>
            </div>
          </>
        )}
      </div>
    </form>
  );
}
