'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ACCOUNT_FIELDS, COMPANY_FIELDS, firstErrors, registerSchema } from '@/lib/auth/auth-schema';
import { registerAccount } from '@/lib/auth/auth-service';
import { getCategories } from '@/api/listings';
import { acceptInvitation, completeInvitation } from '@/api/invitations';
import { setAccessToken } from '@/api/client';
import { writeProfileUpdate } from '@/lib/profile-update';
import { translate } from '@bikia/i18n/dictionaries';
import { localizeFields, localizeMessage } from '@bikia/i18n/auth-messages';
import { DIRS } from '@bikia/i18n/config';
import FlairButton from '@bikia/ui/FlairButton';
import {
  BackLink,
  backClick,
  CheckIcon,
  EmailField,
  MailIcon,
  PasswordField,
  PhoneField,
  TextAreaField,
  TextField,
} from './Fields';

const INVITE_ROLE_KEYS = {
  OWNER: 'dash.permissions.owner',
  ADMIN: 'dash.permissions.admin',
  SELLER: 'dash.permissions.seller',
  BUYER: 'dash.permissions.buyer',
};

function inviteRoleLabel(roleName, t) {
  const key = INVITE_ROLE_KEYS[String(roleName ?? '').trim().toUpperCase()];
  return key ? t(key) : String(roleName ?? '');
}

function resolveDashboardRole(roles = [], fallbackRole = '') {
  const normalized = [
    ...(Array.isArray(roles) ? roles : []),
    ...(fallbackRole ? [fallbackRole] : []),
  ]
    .map((item) => String(item ?? '').trim().toUpperCase())
    .filter(Boolean);

  if (normalized.some((r) => ['OWNER', 'COMPANY_OWNER', 'OWNER_COMPANY'].includes(r))) return 'COMPANY_OWNER';
  if (normalized.some((r) => ['ADMIN', 'COMPANY_ADMIN', 'ADMIN_COMPANY'].includes(r))) return 'COMPANY_ADMIN';
  if (normalized.includes('SELLER') && normalized.includes('BUYER')) return 'SELLER_BUYER';
  if (normalized.includes('BUYER')) return 'BUYER';
  if (normalized.includes('DRIVER')) return 'DRIVER';
  if (normalized.includes('SELLER')) return 'SELLER';
  return '';
}

const EMPTY = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  companyName: '',
  companyEmail: '',
  companyPhone: '',
  country: '',
  city: '',
  street: '',
  description: '',
  interestIds: [],
  customInterest: '',
};

export default function RegisterForm({ lang = 'en', onBack }) {
  const router = useRouter();
  return (
    <RegisterFormBody lang={lang} onBack={onBack} onDone={() => { router.push('/login'); router.refresh(); }} />
  );
}

export function RegisterFormBody({ onDone, onBack, lang = 'en' }) {
  const dir = DIRS[lang] ?? 'ltr';

  const refs = {
    firstName: useRef(null),
    lastName: useRef(null),
    email: useRef(null),
    phone: useRef(null),
    password: useRef(null),
    confirmPassword: useRef(null),
    companyName: useRef(null),
    companyEmail: useRef(null),
    companyPhone: useRef(null),
    country: useRef(null),
    city: useRef(null),
    street: useRef(null),
    description: useRef(null),
    interestIds: useRef(null),
    customInterest: useRef(null),
  };
  const id = useId();
  const [v, setV] = useState(EMPTY);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState({});
  const [formError, setFormError] = useState(null);
  const [status, setStatus] = useState('idle');
  const [invite, setInvite] = useState(null);
  const [categories, setCategories] = useState([]);
  const doneRef = useRef(null);
  const busy = status !== 'idle';
  const inviteMode = invite?.status === 'ready';

  const local = useMemo(() => {
    const r = registerSchema.safeParse(v);
    const relevant = step === 1 ? ACCOUNT_FIELDS : COMPANY_FIELDS;
    const out = r.success ? {} : firstErrors(r.error.issues, relevant);

    if (step === 1 && !v.confirmPassword && !submitted && !v.password) delete out.confirmPassword;
    return out;
  }, [v, submitted, step]);

  const t = (key) => translate(lang, key);

  useEffect(() => {
    let alive = true;
    getCategories()
      .then((res) => {
        if (alive && Array.isArray(res?.data)) setCategories(res.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const toggleInterest = (categoryId) => {
    setV((prev) => {
      const current = Array.isArray(prev.interestIds) ? prev.interestIds : [];
      const next = current.includes(categoryId)
        ? current.filter((id) => id !== categoryId)
        : [...current, categoryId];
      return { ...prev, interestIds: next };
    });
    setServer((prev) => ({ ...prev, interestIds: undefined, customInterest: undefined }));
    setFormError(null);
  };

  const [otherOpen, setOtherOpen] = useState(false);
  const otherSelected = otherOpen || Boolean(v.customInterest?.trim());

  useEffect(() => {
    let token = new URLSearchParams(window.location.search).get('invitation');
    if (!token) {
      try {
        token = window.sessionStorage.getItem('bikia_invitation_token');
      } catch {}
    }
    if (!token) return undefined;
    let alive = true;
    setInvite({ status: 'loading', token });
    acceptInvitation(token)
      .then((res) => {
        if (!alive) return;
        try {
          window.sessionStorage.removeItem('bikia_invitation_token');
        } catch {}
        const data = res?.data ?? null;
        if (!data || data.userExists) {
          setInvite({ status: 'error', token, message: data?.userExists ? 'exists' : 'invalid' });
          return;
        }
        setInvite({ status: 'ready', token, data });
        const company = data.company ?? {};
        setV((prev) => ({
          ...prev,
          email: data.email ?? prev.email,
          companyName: company.name ?? '',
          companyEmail: company.email ?? '',
          companyPhone: company.phone ?? '',
          country: company.country ?? '',
          city: company.city ?? '',
          street: company.street ?? '',
          description: company.description ?? '',
        }));
      })
      .catch(() => {
        if (alive) {
          try {
            window.sessionStorage.removeItem('bikia_invitation_token');
          } catch {}
          setInvite({ status: 'error', token, message: 'invalid' });
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const shown = (key) => localizeMessage(
    lang,
    server[key] ?? (
      touched[key] || submitted || (key === 'confirmPassword' && v.password)
        ? local[key]
        : undefined
    ),
  );

  const set = (key) => (val) => {
    setV((prev) => ({ ...prev, [key]: val }));
    setServer((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  };

  const blur = (key) => () => setTouched((prev) => ({ ...prev, [key]: true }));

  const field = (key) => ({
    value: v[key],
    onChange: set(key),
    onBlur: blur(key),
    error: shown(key),
    disabled: busy,
    inputRef: refs[key],
  });

  function next(e) {
    e.preventDefault();
    const bad = ACCOUNT_FIELDS.find((k) => local[k]);

    if (bad) {
      setSubmitted(true);
      refs[bad]?.current?.focus();
      return;
    }
    setFormError(null);
    setSubmitted(false);
    setTouched({});
    setServer({});
    setStep(2);
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    const bad = inviteMode ? null : COMPANY_FIELDS.find((k) => local[k]);

    if (bad) {
      refs[bad]?.current?.focus();
      return;
    }

    setFormError(null);
    setStatus('loading');

    if (inviteMode) {
      try {
        const res = await completeInvitation({
          token: invite.token,
          name: `${v.firstName} ${v.lastName}`.trim(),
          phone: v.phone,
          password: v.password,
        });
        const accessToken = res?.data?.accessToken;
        if (accessToken) setAccessToken(accessToken);
        const assignedRoles = Array.isArray(res?.data?.roles) && res.data.roles.length
          ? res.data.roles
          : Array.isArray(res?.data?.user?.roles)
            ? res.data.user.roles
            : [];
        const targetRole = resolveDashboardRole(assignedRoles, res?.data?.role ?? invite.data?.role?.name);
        if (res?.data?.user?.id) {
          writeProfileUpdate({
            name: res.data.user.name ?? '',
            avatar: res.data.user.avatarUrl ?? '',
            role: targetRole,
          }, res.data.user.id);
        }
        const nextUrl = targetRole
          ? `/dashboard?section=home&role=${encodeURIComponent(targetRole)}`
          : '/dashboard?section=home';
        window.location.assign(nextUrl);
        return;
      } catch (err) {
        setStatus('idle');
        setFormError(localizeMessage(lang, err?.message) || t('auth.err.generic'));
        return;
      }
    }

    const r = await registerAccount(v);

    if (r.ok) {
      if (r.next === 'verify') {
        setStatus('verify');
        setTimeout(() => doneRef.current?.focus(), 0);
        return;
      }

      setStatus('created');
      setTimeout(onDone, 900);
      return;
    }

    setStatus('idle');
    const f = r.fields ?? {};
    setServer(localizeFields(lang, f));

    const back = ACCOUNT_FIELDS.find((k) => f[k]);
    const here = COMPANY_FIELDS.find((k) => f[k]);
    if (back) {
      setStep(1);
      refs[back].current?.focus();
    } else if (here) refs[here].current?.focus();
    else setFormError(localizeMessage(lang, r.error));
  }

  if (invite?.status === 'loading') {
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="status">
        <div className="lf-wait">
          <span className="spin" aria-hidden />
        </div>
        <p className="lf-sub">{t('inv.loading')}</p>
      </div>
    );
  }

  if (invite?.status === 'error') {
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="alert">
        <p className="lf-sub">{t(invite.message === 'exists' ? 'inv.accountExists' : 'inv.invalid')}</p>
        <div className="lf-actions">
          <BackLink onBack={onBack}>{t('auth.signIn')}</BackLink>
        </div>
      </div>
    );
  }

  if (status === 'created' || status === 'verify') {
    const verify = status === 'verify';
    return (
      <div className="lf lf-done" dir={dir} lang={lang} role="status">
        <div className="lf-done-ic">{verify ? <MailIcon /> : <CheckIcon />}</div>
        <h2 ref={doneRef} tabIndex={-1}>
          {verify ? t('register.verifyTitle') : t('register.createdTitle')}
        </h2>
        <p className="lf-sub">
          {verify ? (
            <>
              {t('register.verifyText1')} <b>{v.email}</b>. {t('register.verifyText2')}
            </>
          ) : (
            t('register.createdText')
          )}
        </p>
        {verify ? (
          <div className="lf-actions">
            <FlairButton href="/login" className="lf-submit" onClick={backClick(onBack)}>
              {t('auth.backToSignIn')}
            </FlairButton>
          </div>
        ) : (
          <div className="lf-wait">
            <span className="spin" aria-hidden />
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={step === 1 ? next : submit} noValidate className="lf lf-register" dir={dir} lang={lang} aria-labelledby={`${id}-h`} aria-busy={status === 'loading'}>
      <div className="lf-rail">
        <div className="lf-intro">
          <h2 id={`${id}-h`}>{step === 1 ? t('register.title') : t('register.companyTitle')}</h2>
          <p className="lf-sub">
            {step === 1 ? (
              <>
                {t('register.sub1')}
                <br />
                {t('register.sub2')}
              </>
            ) : (
              t('register.companySub')
            )}
          </p>
        </div>
        <p className="lf-signup">
          {t('register.haveAccount')} <BackLink onBack={onBack}>{t('auth.signIn')}</BackLink>
        </p>
      </div>

      <div className="lf-fields">
        <div role="alert" aria-live="assertive" className={formError ? 'lf-alert' : 'sr-only'}>
          {formError}
        </div>

        {step === 1 ? (
          <>
            <TextField id={`${id}-fn`} name="given-name" label={t('register.firstName')} icon="user" placeholder={t('register.ph.firstName')} autoComplete="given-name" autoCapitalize="words" lang={lang} {...field('firstName')} />
            <TextField id={`${id}-ln`} name="family-name" label={t('register.lastName')} icon="user" placeholder={t('register.ph.lastName')} autoComplete="family-name" autoCapitalize="words" lang={lang} {...field('lastName')} />
            <PhoneField id={`${id}-ph`} label={t('register.phone')} lang={lang} {...field('phone')} />
            <EmailField id={`${id}-e`} label={t('register.email')} {...field('email')} disabled={busy || inviteMode} />
            <div className="lf-pw-pair">
              <PasswordField id={`${id}-p`} label={t('register.password')} autoComplete="new-password" rules lang={lang} {...field('password')} />
              <PasswordField id={`${id}-c`} label={t('register.confirmPassword')} autoComplete="new-password" lang={lang} {...field('confirmPassword')} />
            </div>

            <FlairButton type="submit" className="lf-submit">
              {t('register.next')}
            </FlairButton>
          </>
        ) : inviteMode ? (
          <>
            <TextField id={`${id}-co`} name="organization" label={t('register.companyName')} icon="company" placeholder={t('register.ph.companyName')} autoComplete="organization" autoCapitalize="words" lang={lang} {...field('companyName')} disabled />
            <PhoneField id={`${id}-cp`} label={t('register.companyPhone')} lang={lang} {...field('companyPhone')} disabled />
            <EmailField id={`${id}-ce`} name="company-email" label={t('register.companyEmail')} {...field('companyEmail')} disabled />
            <TextField id={`${id}-cy`} name="country-name" label={t('register.country')} icon="globe" placeholder={t('register.ph.country')} autoComplete="country-name" autoCapitalize="words" lang={lang} {...field('country')} disabled />
            <TextField id={`${id}-ci`} name="address-level2" label={t('register.city')} icon="pin" placeholder={t('register.ph.city')} autoComplete="address-level2" autoCapitalize="words" lang={lang} {...field('city')} disabled />
            <TextField id={`${id}-st`} name="address-line1" label={t('register.street')} icon="road" placeholder={t('register.ph.street')} autoComplete="address-line1" autoCapitalize="words" lang={lang} {...field('street')} disabled />
            <TextAreaField id={`${id}-de`} name="description" label={t('register.description')} placeholder={t('register.ph.description')} {...field('description')} disabled />
            <TextField
              id={`${id}-role`}
              label={t('inv.role')}
              value={inviteRoleLabel(invite.data?.role?.name, t)}
              onChange={() => {}}
              disabled
              lang={lang}
            />

            <div className="lf-step-actions">
              <FlairButton type="button" className="lf-submit lf-back" onClick={() => { setFormError(null); setStep(1); }} disabled={busy}>
                {t('register.back')}
              </FlairButton>
              <FlairButton type="submit" className="lf-submit" disabled={busy}>
                {status === 'loading' ? (
                  <>
                    <span className="spin" aria-hidden /> {t('register.creating')}
                  </>
                ) : (
                  t('register.create')
                )}
              </FlairButton>
            </div>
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

            <div className="lf-interests" ref={refs.interestIds} tabIndex={-1}>
              <span className="lf-label">{t('register.interests')}</span>
              <div className="lf-interest-chips" role="group" aria-label={t('register.interests')}>
                {categories.map((cat) => {
                  const selected = (v.interestIds ?? []).includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={`lf-chip${selected ? ' lf-chip-on' : ''}`}
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => toggleInterest(cat.id)}
                    >
                      {cat.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`lf-chip${otherSelected ? ' lf-chip-on' : ''}`}
                  aria-pressed={otherSelected}
                  disabled={busy}
                  onClick={() => {
                    setOtherOpen((open) => {
                      const next = !open;
                      if (!next) set('customInterest')('');
                      else setTimeout(() => refs.customInterest.current?.focus(), 0);
                      return next;
                    });
                  }}
                >
                  {t('register.interestOther')}
                </button>
              </div>
              {otherSelected && (
                <input
                  ref={refs.customInterest}
                  className="lf-input"
                  type="text"
                  value={v.customInterest}
                  onChange={(e) => set('customInterest')(e.target.value)}
                  onBlur={blur('customInterest')}
                  maxLength={120}
                  placeholder={t('register.interestOtherPh')}
                  disabled={busy}
                  lang={lang}
                />
              )}
              {(shown('interestIds') || shown('customInterest')) && (
                <span className="lf-err" role="alert">{shown('interestIds') || shown('customInterest')}</span>
              )}
              <p className="lf-hint">{t('register.interestsHint')}</p>
            </div>

            <div className="lf-step-actions">
              <FlairButton type="button" className="lf-submit lf-back" onClick={() => { setFormError(null); setStep(1); }} disabled={busy}>
                {t('register.back')}
              </FlairButton>
              <FlairButton type="submit" className="lf-submit" disabled={busy}>
                {status === 'loading' ? (
                  <>
                    <span className="spin" aria-hidden /> {t('register.creating')}
                  </>
                ) : (
                  t('register.create')
                )}
              </FlairButton>
            </div>
          </>
        )}
      </div>
    </form>
  );
}
