'use client';

import { MATERIAL_CATEGORIES, isOtherCategory, unitLabel, unitShort } from '@/lib/listings/create';
import s from './CreateListing.module.css';

function Section({ title, onEdit, editLabel, children }) {
  return (
    <section className={s.sec}>
      <div className={s.secHead}>
        <h3>{title}</h3>
        <button type="button" className={s.linkBtn} onClick={onEdit}>
          {editLabel}
        </button>
      </div>
      {children}
    </section>
  );
}

const Row = ({ label, children, full }) => (
  <div className={full ? s.rowFull : undefined}>
    <dt>{label}</dt>
    <dd>{children || '—'}</dd>
  </div>
);

export default function StepReview({ form, t, lang, onEdit, categories = [] }) {
  const edit = t('listings.new.edit');
  const yesNo = (v) => (v === 'yes' ? t('listings.new.yes') : t('listings.new.no'));
  const fixed = form.quantityMode === 'fixed';
  const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
  const isOther = isOtherCategory(form.category, categories);
  const foundCategory = categories.find((c) => c.id === form.category)?.name;
  const fallbackCategory = MATERIAL_CATEGORIES.includes(form.category)
    ? t(`listings.cat.${form.category}`)
    : form.category;
  const categoryName = isOther ? null : (foundCategory ?? fallbackCategory);

  return (
    <div className={s.review}>
      <Section title={t('listings.new.sec.material')} onEdit={() => onEdit(1)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('listings.new.f.title')} full>
            {form.title}
          </Row>
          <Row label={t('listings.new.f.category')}>{isOther ? `${t('listings.new.cat.other')} – ${form.customCategory.trim()}` : categoryName}</Row>
          <Row label={t('listings.new.f.condition')}>{form.condition === 'used' ? t('listings.new.cond.used') : t(`listings.cond.${form.condition}`)}</Row>
          <Row label={t('listings.new.f.specification')}>{form.specification}</Row>
        </dl>
      </Section>

      <Section title={t('listings.new.sec.media')} onEdit={() => onEdit(1)} editLabel={edit}>
        <ul className={s.thumbs}>
          {form.images.map((i) => (
            <li key={i.id} className={s.thumb}>
              <img src={i.url} alt={i.file.name} />
            </li>
          ))}
        </ul>
        {form.videos.map((v) => (
          <div key={v.id} className={s.videoBox}>
            <video src={v.url} controls preload="metadata" />
            <div className={s.videoMeta}>
              <span>{v.file.name}</span>
              <small>{t('listings.new.video.length').replace('{s}', v.duration)}</small>
            </div>
          </div>
        ))}
      </Section>

      <Section title={t('listings.new.sec.quantity')} onEdit={() => onEdit(2)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('listings.new.f.quantityMode')}>{t(`listings.new.qm.${form.quantityMode}`)}</Row>
          <Row label={t('listings.new.f.availableQty')}>{`${num(form.quantity)} ${unitShort(form.unit, lang)}`}</Row>
          {!fixed && <Row label={t('listings.new.f.minQty')}>{`${num(form.minimumOrder)} ${unitShort(form.unit, lang)}`}</Row>}
          <Row label={t('listings.new.f.unit')}>{unitLabel(form.unit, lang)}</Row>
          <Row label={t('listings.new.f.notes')} full>
            <span className={s.pre}>{form.quantityNotes.trim()}</span>
          </Row>
        </dl>
      </Section>

      <Section title={t('listings.new.sec.pricing')} onEdit={() => onEdit(3)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('listings.new.f.price')}>{t('listings.new.review.price').replace('{price}', num(form.price)).replace('{unit}', unitShort(form.unit, lang))}</Row>
          <Row label={t('listings.new.f.negotiable')}>{yesNo(form.negotiable)}</Row>
          <Row label={t('listings.new.f.shippingIncluded')}>{yesNo(form.shippingIncluded)}</Row>
        </dl>
      </Section>

      <Section title={t('listings.new.sec.location')} onEdit={() => onEdit(4)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('listings.new.f.country')}>{form.country.trim()}</Row>
          <Row label={t('listings.new.f.city')}>{form.city.trim()}</Row>
          <Row label={t('listings.new.f.address')} full>
            {form.address.trim()}
          </Row>
          <Row label={t('listings.new.f.shippingResponsibility')}>{t(`listings.new.ship.${form.shippingResponsibility}`)}</Row>
        </dl>
      </Section>
    </div>
  );
}
