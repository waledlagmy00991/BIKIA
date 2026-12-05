'use client';

import { Choice, Field, TextInput, describe } from '../../listings/create/CreateFields';
import { errorText } from '@/lib/listings/create';
import { DURATIONS, MAX_DURATION_DAYS, MIN_DURATION_DAYS } from '@/lib/auctions/create';
import styles from '../auctions.module.css';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

function DurationField({ id, label, hint, error, value, onChange }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input id={id} type="number" min={MIN_DURATION_DAYS} max={MAX_DURATION_DAYS} step="1" inputMode="numeric" className={styles.field} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} />
    </Field>
  );
}

export default function StepSchedule({ form, set, errors, t }) {
  const e = (key) => errorText(t, errors[key]);
  const custom = form.duration === 'custom';

  return (
    <div className={s.grid2}>
      <h3 className={`${s.full} ${a.groupFirst}`}>{t('auc.new.group.timing')}</h3>

      <p className={`${s.full} ${s.hint}`}>{t('auc.new.start.fixed.hint')}</p>

      <Choice name="auc-duration" legend={t('auc.new.f.duration')} hint={t('auc.new.hint.duration')} value={form.duration} onChange={(value) => set({ duration: value })} error={e('duration')} full spaced options={[...DURATIONS.map((days) => ({ value: days, label: t(`auc.new.dur.${days}`) })), { value: 'custom', label: t('auc.new.dur.custom') }]} />

      {custom && (
        <DurationField id="auc-custom-duration" label={t('auc.new.customDuration')} hint={t('auc.new.customDuration.hint')} error={e('customDurationDays')} value={form.customDurationDays} onChange={(value) => set({ customDurationDays: value })} />
      )}

      <h3 className={`${s.full} ${a.group}`}>{t('auc.new.group.location')}</h3>

      <Field id="auc-country" label={t('listings.new.f.country')} error={e('country')}>
        <TextInput id="auc-country" value={form.country} onChange={(value) => set({ country: value })} error={e('country')} placeholder={t('listings.new.ph.country')} maxLength={60} />
      </Field>

      <Field id="auc-city" label={t('listings.new.f.city')} error={e('city')}>
        <TextInput id="auc-city" value={form.city} onChange={(value) => set({ city: value })} error={e('city')} placeholder={t('listings.new.ph.city')} maxLength={60} />
      </Field>

      <p className={`${s.full} ${s.hint}`}>{t('auc.new.hint.location')}</p>
    </div>
  );
}
