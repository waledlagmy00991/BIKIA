'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { createDraftListing, createListing, getCategories } from '@/api/listings';
import { ensureAccessToken } from '@/api/client';
import { useCreateEligibility } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { DIRS } from '@bikia/i18n/config';
import { translate } from '@bikia/i18n/dictionaries';
import {
  STEPS,
  STEP_COUNT,
  STEP_PERCENT,
  buildListingFormData,
  buildPendingListing,
  initialForm,
  validateAll,
  validateStep,
} from '@/lib/listings/create';
import mk from '../listings.module.css';
import StepMaterial from './StepMaterial';
import StepQuantity from './StepQuantity';
import StepPricing from './StepPricing';
import StepLocation from './StepLocation';
import StepReview from './StepReview';
import s from './CreateListing.module.css';

const WIZARD_LANG = null;

const BODY = [StepMaterial, StepQuantity, StepPricing, StepLocation, StepReview];

const Arrow = () => (
  <svg className={s.arrow} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const Check = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m5 12 5 5 9-10" />
  </svg>
);

export default function ListingWizard() {
  const router = useRouter();
  const eligibility = useCreateEligibility();
  const site = usePreferences();
  const lang = WIZARD_LANG ?? site.lang;
  const t = useMemo(
    () => (WIZARD_LANG ? (key) => translate(WIZARD_LANG, key) : site.t),
    [site.t],
  );
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState(1);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [fromReview, setFromReview] = useState(false);
  const [submitted, setSubmitted] = useState(null);
  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState('');
  const topRef = useRef(null);
  const bodyRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    ensureAccessToken().then((token) => {
      if (!token) {
        router.replace('/login?next=/listings/new');
      }
    });
  }, [router]);

  const loadCategories = useCallback(() => {
    setCategoriesError('');
    return getCategories()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        setCategories(list);
        if (!list.length) setCategoriesError(t('listings.new.err.submit'));
      })
      .catch((err) => {
        setCategoriesError(err?.message || t('listings.new.err.submit'));
      });
  }, [t]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(
    () => () => {
      formRef.current.images.forEach((i) => URL.revokeObjectURL(i.url));
      formRef.current.videos.forEach((v) => URL.revokeObjectURL(v.url));
    },
    [],
  );

  const set = useCallback((patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
    setBanner('');
  }, []);

  const goto = (n) => {
    setStep(n);
    setErrors({});
    setBanner('');
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const focusFirstError = () => setTimeout(() => bodyRef.current?.querySelector('[aria-invalid="true"]')?.focus?.(), 0);

  const next = () => {
    const found = validateStep(step, form, categories);
    if (Object.keys(found).length) {
      setErrors(found);
      setBanner('listings.new.err.fix');
      return focusFirstError();
    }
    setDone((d) => Math.max(d, step));
    goto(fromReview ? STEP_COUNT : step + 1);
    setFromReview(false);
  };

  const edit = (n) => {
    setFromReview(true);
    goto(n);
  };

  const submit = async () => {
    if (sending) return;
    const problem = validateAll(form, categories);
    if (problem) {
      setFromReview(true);
      goto(problem.step);
      setErrors(problem.errors);
      setBanner('listings.new.err.fix');
      return focusFirstError();
    }
    setSending(true);
    setBanner('');
    try {
      const body = await createListing(buildListingFormData(form, categories));
      if (!body?.data?.id) {
        setBanner('listings.new.err.submit');
        return;
      }
      setDone(STEP_COUNT);
      setSubmitted(buildPendingListing(form));
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch (err) {
      if (err?.status === 401) {
        setBanner('listings.new.err.submitAuth');
      } else {
        const detail = err?.data?.errors?.[0]?.message || err?.data?.details?.[0]?.message || err?.message;
        setBanner(detail || 'listings.new.err.submit');
      }
    } finally {
      setSending(false);
    }
  };

  const saveDraft = async () => {
    if (savingDraft || sending) return;
    if (!categories.some((category) => category.id === form.category)) {
      setBanner('listings.new.err.draftCategory');
      return;
    }
    setSavingDraft(true);
    setBanner('');
    try {
      const body = await createDraftListing(buildListingFormData(form, categories));
      if (!body?.data?.id) {
        setBanner('listings.new.err.submit');
        return;
      }
      router.push('/dashboard?section=listings');
    } catch (err) {
      const detail = err?.data?.errors?.[0]?.message || err?.data?.details?.[0]?.message || err?.message;
      setBanner(detail || 'listings.new.err.submit');
    } finally {
      setSavingDraft(false);
    }
  };

  const percent = Math.round(done * STEP_PERCENT);
  const Body = BODY[step - 1];
  const name = (n) => t(`listings.new.step.${STEPS[n - 1]}`);

  if (eligibility.status === 'done' && !eligibility.allowed) {
    const lockedMsg = t(eligibility.reason === 'role' ? 'listings.lockedRole' : 'listings.lockedVerification');
    return (
      <main className={mk.page}>
        <div className={s.wizard} ref={topRef} dir={DIRS[lang]} lang={lang}>
          <h1 className={mk.title}>{t('listings.new.title')}</h1>
          <div className={s.card} role="alert">
            <p className={s.banner}>{lockedMsg}</p>
            <div className={s.nav}>
              <FlairButton href="/listings" className={s.back}>
                {t('listings.title')}
              </FlairButton>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={mk.page}>
      <div className={s.wizard} ref={topRef} dir={DIRS[lang]} lang={lang}>
        <h1 className={mk.title}>{t('listings.new.title')}</h1>
        <p className={mk.sub}>{t('listings.new.sub')}</p>

        <div className={s.progress}>
          <div className={s.progressHead}>
            <span>{t('listings.new.progress')}</span>
            <b>{percent}%</b>
          </div>
          <div className={s.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('listings.new.progress')}>
            <div className={s.fill} style={{ inlineSize: `${percent}%` }} />
          </div>

          <ol className={s.steps} aria-label={t('listings.new.steps')}>
            {STEPS.map((_, i) => {
              const n = i + 1;
              const complete = n <= done;
              const reachable = n < step || n <= done + 1;
              return (
                <li key={n} className={`${s.stepItem} ${n === step && !submitted ? s.current : ''} ${complete ? s.complete : ''}`}>
                  <button type="button" className={s.stepBtn} disabled={!reachable || n === step || !!submitted} onClick={() => { setFromReview(false); goto(n); }} aria-current={n === step ? 'step' : undefined}>
                    <span className={s.dot}>{complete ? <Check /> : n}</span>
                    <span className={s.stepName}>{name(n)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {submitted ? (
          <section className={`${s.card} ${s.success}`} role="status">
            <span className={s.successIcon}>
              <Check />
            </span>
            <h2>{t('listings.new.success.title')}</h2>
            <p>{t('listings.new.success.msg1')}</p>
            <p>{t('listings.new.success.msg2')}</p>
            <p className={s.hint}>{t('listings.new.success.note')}</p>
            <p className={s.badgeRow}>
              <span>{t('listings.new.status.label')}</span>
              <b className={s.badge}>{t('listings.new.status.pending')}</b>
            </p>
            <FlairButton href="/listings" className={s.primary}>
              {t('listings.new.success.back')}
            </FlairButton>
          </section>
        ) : (
          <section className={s.card} aria-labelledby="lc-step-title">
            <p className={s.stepOf}>{t('listings.new.stepOf').replace('{n}', step).replace('{total}', STEP_COUNT)}</p>
            <h2 id="lc-step-title" className={s.stepTitle}>
              {step === STEP_COUNT ? t('listings.new.review.title') : name(step)}
            </h2>

            {step === STEP_COUNT && <p className={s.stepSub}>{t('listings.new.review.sub')}</p>}

            {banner && (
              <p className={s.banner} role="alert">
                {banner.startsWith('listings.') ? t(banner) : banner}
              </p>
            )}

            <div ref={bodyRef} key={step} className={s.stepBody}>
              <Body form={form} set={set} errors={errors} t={t} lang={lang} onEdit={edit} categories={categories} categoriesError={categoriesError} onRetryCategories={loadCategories} />
            </div>

            {step === STEP_COUNT && <p className={s.hint}>{t('listings.new.submitNote')}</p>}

            <div className={s.actions}>
              {step > 1 ? (
                <FlairButton type="button" className={s.prevFlair} onClick={() => { setFromReview(false); goto(step - 1); }}>
                  <Arrow />
                  {t('listings.new.prev')}
                </FlairButton>
              ) : (
                <Link href="/listings" className={s.prev}>
                  {t('listings.new.success.back')}
                </Link>
              )}
              <button type="button" className={s.draft} onClick={saveDraft} disabled={savingDraft || sending}>
                {savingDraft ? t('listings.new.savingDraft') : t('listings.new.saveDraft')}
              </button>
              {step < STEP_COUNT ? (
                <FlairButton type="button" className={s.primary} onClick={next}>
                  {fromReview ? t('listings.new.backToReview') : t('listings.new.next')}
                  <Arrow />
                </FlairButton>
              ) : (
                <FlairButton type="button" className={s.primary} onClick={submit} disabled={sending}>
                  {sending ? t('listings.new.submitting') : t('listings.new.submit')}
                </FlairButton>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
