'use client';

import { isOtherCategory, unitLabel, unitShort } from '@/lib/listings/create';
import { reserveValue, selectedDurationDays } from '@/lib/auctions/create';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

function Section({ title, onEdit, editLabel, children }) {
  return (
    <section className={`${s.sec} ${a.reviewSec}`}>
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
  const num = (value) => Number(value).toLocaleString('en-US', { maximumFractionDigits: 3 });
  const money = (value) => `${num(value)} ${t('auc.unit.egp')}`;
  const reserve = reserveValue(form);
  const duration = t('auc.duration.days').replace('{days}', String(selectedDurationDays(form)));

  return (
    <div className={s.review}>
      <Section title={t('auc.new.sec.material')} onEdit={() => onEdit(1)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('auc.new.f.title')} full>
            {form.title.trim()}
          </Row>
          <Row label={t('listings.new.f.category')}>{isOtherCategory(form.category, categories) ? `${categories.find((c) => c.id === form.category)?.name ?? ''} – ${form.customCategory.trim()}` : (categories.find((c) => c.id === form.category)?.name ?? form.category)}</Row>
          <Row label={t('listings.new.f.condition')}>{form.condition === 'used' ? t('listings.new.cond.used') : t(`listings.cond.${form.condition}`)}</Row>
          <Row label={t('auc.new.f.description')} full>
            <span className={s.pre}>{form.description.trim()}</span>
          </Row>
        </dl>
      </Section>

      <Section title={t('auc.new.sec.photos')} onEdit={() => onEdit(1)} editLabel={edit}>
        <ul className={s.thumbs}>
          {form.images.map((image) => (
            <li key={image.id} className={s.thumb}>
              <img src={image.url} alt={image.file.name} />
            </li>
          ))}
        </ul>
        {form.videos.map((video) => (
          <div key={video.id} className={s.videoBox}>
            <video src={video.url} controls preload="metadata" />
            <div className={s.videoMeta}>
              <span>{video.file.name}</span>
              <small>{t('listings.new.video.length').replace('{s}', video.duration)}</small>
            </div>
          </div>
        ))}
      </Section>

      <Section title={t('auc.new.sec.quantity')} onEdit={() => onEdit(2)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('auc.new.f.quantity')}>{`${num(form.quantity)} ${unitShort(form.unit, lang)}`}</Row>
          <Row label={t('auc.new.f.unit')}>{unitLabel(form.unit, lang)}</Row>
          <Row label={t('auc.new.f.notes')} full>
            <span className={s.pre}>{form.quantityNotes.trim()}</span>
          </Row>
        </dl>
      </Section>

      <Section title={t('auc.new.sec.pricing')} onEdit={() => onEdit(3)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('auc.form.startPrice')}>{money(form.startPrice)}</Row>
          <Row label={t('auc.new.reserve.title')} full>
            {reserve ? money(reserve) : t('auc.new.review.notSet')}
          </Row>
        </dl>
      </Section>

      <Section title={t('auc.new.sec.schedule')} onEdit={() => onEdit(4)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('auc.new.f.duration')}>{duration}</Row>
        </dl>
        <p className={s.hint}>{t('auc.new.duration.activationHint')}</p>
      </Section>

      <Section title={t('auc.new.sec.location')} onEdit={() => onEdit(4)} editLabel={edit}>
        <dl className={s.dl}>
          <Row label={t('listings.new.f.country')}>{form.country.trim()}</Row>
          <Row label={t('listings.new.f.city')}>{form.city.trim()}</Row>
          <Row label={t('listings.new.f.shippingResponsibility')}>
            {form.shippingResponsibility ? t(`listings.new.ship.${form.shippingResponsibility}`) : ''}
          </Row>
        </dl>
      </Section>
    </div>
  );
}
