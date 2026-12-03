'use client';

import FlairButton from '@bikia/ui/FlairButton';
import s from './AboutPage.module.css';

export default function TeamGallery({ slides = [], onSelectMember }) {
  return (
    <div className={s.teamGrid}>
      {slides.map((slide) => (
        <article key={slide.id} className={s.teamCard}>
          <div className={s.teamPhotoWrap} onClick={() => onSelectMember?.(slide)}>
            <img className={s.teamPhoto} src={slide.src} alt={slide.name || slide.title || ''} />
          </div>
          <div className={s.teamCaption}>
            <span className={s.teamMemberRole}>{slide.name}</span>
            <FlairButton type="button" className={s.teamFlairBtn} onClick={() => onSelectMember?.(slide)}>
              {slide.ctaLabel}
            </FlairButton>
          </div>
        </article>
      ))}
    </div>
  );
}
