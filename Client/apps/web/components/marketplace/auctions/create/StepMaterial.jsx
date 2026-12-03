'use client';

import { Choice, Field, Select, TextArea, TextInput } from '../../listings/create/CreateFields';
import { MATERIAL_CATEGORIES, MATERIAL_CONDITIONS, OTHER_CATEGORY, errorText } from '@/lib/listings/create';
import { LIMITS } from '@/lib/auctions/create';
import s from '../../listings/create/CreateListing.module.css';
import AuctionPhotos from './AuctionPhotos';
import AuctionVideos from './AuctionVideos';

export default function StepMaterial({ form, set, errors, t }) {
  const e = (key) => errorText(t, errors[key]);

  return (
    <div className={s.grid2}>
      <Field id="auc-title" label={t('auc.new.f.title')} error={e('title')} full>
        <TextInput id="auc-title" value={form.title} onChange={(value) => set({ title: value })} error={e('title')} placeholder={t('auc.new.ph.title')} />
      </Field>

      <Field id="auc-category" label={t('listings.new.f.category')} error={e('category')} full>
        <Select id="auc-category" value={form.category} onChange={(value) => set({ category: value, customCategory: value === OTHER_CATEGORY ? form.customCategory : '', }) } error={e('category')} placeholder={t('listings.new.select')}>
          {MATERIAL_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item === OTHER_CATEGORY ? t('listings.new.cat.other') : t(`listings.cat.${item}`)}
            </option>
          ))}
        </Select>
      </Field>

      {form.category === OTHER_CATEGORY && (
        <Field id="auc-customCategory" label={t('listings.new.f.customCategory')} error={e('customCategory')} full>
          <TextInput id="auc-customCategory" value={form.customCategory} onChange={(value) => set({ customCategory: value })} error={e('customCategory')} placeholder={t('listings.new.ph.customCategory')} maxLength={60} />
        </Field>
      )}

      <Choice name="auc-condition" legend={t('listings.new.f.condition')} value={form.condition} onChange={(value) => set({ condition: value })} error={e('condition')} full options={MATERIAL_CONDITIONS.map((item) => ({ value: item, label: item === 'used' ? t('listings.new.cond.used') : t(`listings.cond.${item}`), }))} />

      <Field id="auc-description" label={t('auc.new.f.description')} hint={t('auc.new.hint.description')} error={e('description')} full>
        <TextArea id="auc-description" value={form.description} onChange={(value) => set({ description: value })} error={e('description')} hint={t('auc.new.hint.description')} placeholder={t('auc.new.ph.description')} maxLength={LIMITS.descriptionMax} />
      </Field>

      <AuctionPhotos images={form.images} set={set} error={e('images')} t={t} />
      <AuctionVideos videos={form.videos} set={set} error={e('videos')} t={t} />
    </div>
  );
}
