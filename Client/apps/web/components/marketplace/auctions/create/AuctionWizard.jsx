'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import FlairButton from '@bikia/ui/FlairButton';
import { DIRS } from '@bikia/i18n/config';
import { useCreateEligibility } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import {
  STEPS,
  STEP_COUNT,
  STEP_PERCENT,
  buildAuctionFormData,
  formatWhen,
  initialForm,
  validateAll,
  validateStep,
} from '@/lib/auctions/create';
import { logAction } from '@/lib/log';
import { createAuction } from '@/api/auctions';
import { getCategories } from '@/api/listings';
import styles from '../auctions.module.css';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';
import StepMaterial from './StepMaterial';
import StepQuantity from './StepQuantity';
import StepPricing from './StepPricing';
import StepSchedule from './StepSchedule';
import StepReview from './StepReview';

const BODY = [StepMaterial, StepQuantity, StepPricing, StepSchedule, StepReview];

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

export default function AuctionWizard() {
  const { t, lang } = usePreferences();
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState(1);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [fromReview, setFromReview] = useState(false);
  const [submitted, setSubmitted] = useState(null);
  const [sending, setSending] = useState(false);
  const [categories, setCategories] = useState([]);
  const topRef = useRef(null);
  const bodyRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    getCategories()
      .then((res) => setCategories(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(
    () => () => {
      formRef.current.images.forEach((image) => URL.revokeObjectURL(image.url));
      formRef.current.videos.forEach((video) => URL.revokeObjectURL(video.url));
    },
    [],
  );

  const set = useCallback((patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
    setBanner('');
  }, []);

  const scrollTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));

  const goto = (n) => {
    setStep(n);
    setErrors({});
    setBanner('');
    scrollTop();
  };

  const focusFirstError = () => setTimeout(() => bodyRef.current?.querySelector('[aria-invalid="true"]')?.focus?.(), 0);

  const next = () => {
    const found = validateStep(step, form, categories);
    if (Object.keys(found).length) {
      setErrors(found);
      setBanner('listings.new.err.fix');
      return focusFirstError();
    }
    setDone((value) => Math.max(value, step));
    goto(fromReview ? STEP_COUNT : step + 1);
    setFromReview(false);
    return undefined;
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
      let resolvedCategories = categories;
      if (!resolvedCategories.length) {
        const res = await getCategories().catch(() => null);
        resolvedCategories = Array.isArray(res?.data) ? res.data : [];
        if (resolvedCategories.length) setCategories(resolvedCategories);
      }
      const body = await createAuction(buildAuctionFormData(form, resolvedCategories));
      const auction = body?.data;
      if (!auction?.id || !auction?.title) {
        setBanner('auc.new.err.submit');
        return;
      }
      logAction('auctions.create', { id: auction.id, title: auction.title });
      setDone(STEP_COUNT);
      setSubmitted(auction);
      scrollTop();
    } catch (err) {
      setBanner(err?.message || 'auc.new.err.submit');
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    form.images.forEach((image) => URL.revokeObjectURL(image.url));
    form.videos.forEach((video) => URL.revokeObjectURL(video.url));
    setForm(initialForm());
    setStep(1);
    setDone(0);
    setErrors({});
    setBanner('');
    setFromReview(false);
    setSubmitted(null);
    scrollTop();
  };

  const percent = Math.round(done * STEP_PERCENT);
  const Body = BODY[step - 1];
  const name = (n) => t(`auc.new.step.${STEPS[n - 1]}`);
  const money = (value) => `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${t('auc.unit.egp')}`;
  const listingStatus = String(submitted?.listingStatus ?? '').toUpperCase();
  const listingStatusLabel = listingStatus
    ? t(`listings.manage.status.${listingStatus}`)
    : t('auc.ok.statusUnknown');
  const reviewMessageKey = {
    PENDING_AI_REVIEW: 'auc.ok.reviewPending',
    PENDING_MANUAL_REVIEW: 'auc.ok.reviewPending',
    PUBLISHED: 'auc.ok.reviewPublished',
    REJECTED: 'auc.ok.reviewRejected',
    PAUSED: 'auc.ok.reviewChanges',
  }[listingStatus] ?? 'auc.ok.reviewStatus';
  const eligibility = useCreateEligibility();

  if (eligibility.status === 'done' && !eligibility.allowed) {
    const lockedMsg = t(eligibility.reason === 'role' ? 'auc.lockedRole' : 'auc.lockedVerification');
    return (
      <main className={styles.page}>
        <div className={s.wizard} ref={topRef} dir={DIRS[lang]} lang={lang}>
          <Link href="/auctions" className={styles.back}>
            ← {t('auctions.back')}
          </Link>
          <h1 className={styles.formTitle}>{t('auc.form.title')}</h1>
          <div className={s.card} role="alert">
            <p className={s.banner}>{lockedMsg}</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={s.wizard} ref={topRef} dir={DIRS[lang]} lang={lang}>
        <Link href="/auctions" className={styles.back}>
          ← {t('auctions.back')}
        </Link>
        <h1 className={styles.formTitle}>{t('auc.form.title')}</h1>
        <p className={styles.sub}>{t('auc.new.sub')}</p>

        <div className={s.progress}>
          <div className={s.progressHead}>
            <span>{t('listings.new.progress')}</span>
            <b>{percent}%</b>
          </div>
          <div className={s.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('listings.new.progress')}>
            <div className={s.fill} style={{ inlineSize: `${percent}%` }} />
          </div>

          <ol className={s.steps} aria-label={t('auc.new.steps')}>
            {STEPS.map((_, index) => {
              const n = index + 1;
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
            <h2>{t('auc.ok.title')}</h2>
            <p>{t(reviewMessageKey).replace('{status}', listingStatusLabel)}</p>
            <dl className={a.summary}>
              <div>
                <dt>{t('auc.new.f.title')}</dt>
                <dd>{submitted.title}</dd>
              </div>
              <div>
                <dt>{t('auc.form.startPrice')}</dt>
                <dd>{money(submitted.startingPrice)}</dd>
              </div>
              <div>
                <dt>{t('auc.new.f.duration')}</dt>
                <dd>{t('auc.duration.days').replace('{days}', String(submitted.durationDays))}</dd>
              </div>
              <div>
                <dt>{t('auc.details.listingStatus')}</dt>
                <dd>{listingStatusLabel}</dd>
              </div>
              <div>
                <dt>{t('auc.details.endsAt')}</dt>
                <dd>{submitted.endAt ? formatWhen(Date.parse(submitted.endAt), lang) : t('auc.details.endPending')}</dd>
              </div>
            </dl>
            <div className={a.successActions}>
              <FlairButton type="button" className={s.primary} onClick={reset}>
                {t('auc.ok.again')}
              </FlairButton>
              <Link href="/auctions" className={s.prev}>
                {t('auc.new.back')}
              </Link>
            </div>
          </section>
        ) : (
          <section className={s.card} aria-labelledby="auc-step-title">
            <p className={s.stepOf}>{t('listings.new.stepOf').replace('{n}', step).replace('{total}', STEP_COUNT)}</p>
            <h2 id="auc-step-title" className={s.stepTitle}>
              {name(step)}
            </h2>
            {step === STEP_COUNT && <p className={s.stepSub}>{t('auc.new.review.sub')}</p>}

            {banner && (
              <p className={s.banner} role="alert">
                {t(banner)}
              </p>
            )}

            <div ref={bodyRef} key={step} className={s.stepBody}>
              <Body form={form} set={set} errors={errors} t={t} lang={lang} categories={categories} onEdit={edit} />
            </div>

            {step === STEP_COUNT && <p className={s.hint}>{t('auc.new.publishNote')}</p>}

            <div className={s.actions}>
              {step > 1 ? (
                <FlairButton type="button" className={s.prevFlair} onClick={() => { setFromReview(false); goto(step - 1); }}>
                  <Arrow />
                  {t('listings.new.prev')}
                </FlairButton>
              ) : (
                <Link href="/auctions" className={s.prev}>
                  {t('auc.form.cancel')}
                </Link>
              )}
              {step < STEP_COUNT ? (
                <FlairButton type="button" className={s.primary} onClick={next}>
                  {fromReview ? t('listings.new.backToReview') : t('listings.new.next')}
                  <Arrow />
                </FlairButton>
              ) : (
                <FlairButton type="button" className={s.primary} onClick={submit} disabled={sending}>
                  {sending ? t('auc.new.publishing') : t('auc.form.submit')}
                </FlairButton>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
