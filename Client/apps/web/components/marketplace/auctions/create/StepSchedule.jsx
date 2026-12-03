'use client';

import { Choice, Field, TextInput, describe } from '../../listings/create/CreateFields';
import { errorText } from '@/lib/listings/create';
import { DURATIONS, START_MODES, formatWhen, resolveWindow, toLocalInput } from '@/lib/auctions/create';
import styles from '../auctions.module.css';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

function DateField({ id, label, hint, error, value, min, onChange }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input id={id} type="datetime-local" className={`${styles.field} ${a.dt}`} value={value} min={min} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} />
    </Field>
  );
}

function Window({ form, t, lang }) {
  const { start, end } = resolveWindow(form);
  const ready = form.duration && Number.isFinite(start) && Number.isFinite(end) && end > start;
  if (!ready) return null;

  return (
    <p className={`${s.full} ${a.timeline}`}>
      <span>
        {t('auc.new.window.from')}
        <b>{form.startMode === 'later' ? formatWhen(start, lang) : t('auc.new.window.now')}</b>
      </span>
      <span>
        {t('auc.new.window.to')}
        <b>{formatWhen(end, lang)}</b>
      </span>
    </p>
  );
}

export default function StepSchedule({ form, set, errors, t, lang }) {
  const e = (key) => errorText(t, errors[key]);
  const min = toLocalInput(Date.now());
  const custom = form.duration === 'custom';

  return (
    <div className={s.grid2}>
      <h3 className={`${s.full} ${a.groupFirst}`}>{t('auc.new.group.timing')}</h3>

      <Choice name="auc-startMode" legend={t('auc.new.f.startMode')} value={form.startMode} onChange={(value) => set({ startMode: value, ...(value === 'now' ? { startAt: '' } : {}) })} error={e('startMode')} full options={START_MODES.map((mode) => ({ value: mode, label: t(`auc.new.start.${mode}`), hint: t(`auc.new.start.${mode}.hint`), }))} />

      {form.startMode === 'later' && (
        <div className={s.full}>
          <DateField id="auc-startAt" label={t('auc.form.startAt')} error={e('startAt')} value={form.startAt} min={min} onChange={(value) => set({ startAt: value })} />
        </div>
      )}

      <Choice name="auc-duration" legend={t('auc.new.f.duration')} hint={t('auc.new.hint.duration')} value={form.duration} onChange={(value) => set({ duration: value, ...(value === 'custom' ? {} : { endAt: '' }) })} error={e('duration')} full spaced options={[...DURATIONS.map((days) => ({ value: days, label: t(`auc.new.dur.${days}`) })), { value: 'custom', label: t('auc.new.dur.custom') }]} />

      {custom && (
        <div className={s.full}>
          <DateField id="auc-endAt" label={t('auc.form.endAt')} error={e('endAt')} value={form.endAt} min={form.startAt || min} onChange={(value) => set({ endAt: value })} />
        </div>
      )}

      <Window form={form} t={t} lang={lang} />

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
