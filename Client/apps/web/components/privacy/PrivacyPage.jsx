'use client';

import { useEffect, useState } from 'react';
import Reveal from '@/components/home/Reveal';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from '@/components/terms/TermsPage.module.css';

const SECTION_IDS = Array.from(
  { length: 16 },
  (_, index) => `privacy-${index + 1}`,
);

function renderLinkedParagraph(paragraph) {
  return paragraph
    .split(/(bikiateam4@gmail\.com|https:\/\/bikia\.com)/g)
    .map((part, index) => {
      if (part === 'bikiateam4@gmail.com') {
        return (
          <a key={index} href="mailto:bikiateam4@gmail.com" dir="ltr">
            {part}
          </a>
        );
      }
      if (part === 'https://bikia.com') {
        return (
          <a key={index} href="https://bikia.com" dir="ltr">
            {part}
          </a>
        );
      }
      return part;
    });
}

export default function PrivacyPage() {
  const { t, lang, dir } = usePreferences();
  const [activeId, setActiveId] = useState(SECTION_IDS[0]);
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 },
    );
    SECTION_IDS.forEach((id) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      setProgress(
        scrollable > 0
          ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100))
          : 0,
      );
      setShowTop(window.scrollY > 560);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const renderLinks = (compact = false) => (
    <ol className={styles.tocList}>
      {SECTION_IDS.map((id, index) => {
        const linkProps = {
          href: `#${id}`,
          'data-active': activeId === id || undefined,
          'aria-current': activeId === id ? 'location' : undefined,
          onClick: (event) => {
            setActiveId(id);
            if (compact) event.currentTarget.closest('details').open = false;
          },
        };
        return (
          <li key={id}>
            <a {...linkProps}>
              <span className={styles.tocNumber}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <span>{t(`privacy.section.${index + 1}.title`)}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
  const progressProps = {
    className: styles.progressTrack,
    role: 'progressbar',
    'aria-label': t('privacy.progress'),
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': Math.round(progress),
  };
  const alternateTitleProps = {
    className: styles.alternateTitle,
    lang: lang === 'ar' ? 'en' : 'ar',
    dir: lang === 'ar' ? 'ltr' : 'rtl',
  };
  const backToTopProps = {
    className: styles.backToTop,
    type: 'button',
    'aria-label': t('privacy.backToTop'),
    'data-visible': showTop || undefined,
    onClick: () =>
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      }),
  };

  return (
    <main className={styles.page} data-privacy-page dir={dir} lang={lang}>
      <div {...progressProps}>
        <span style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
      <section className={styles.hero} aria-labelledby="privacy-title">
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroInner}>
          <p className={styles.eyebrow}>
            <span />
            {t('privacy.eyebrow')}
          </p>
          <h1 className={styles.title} id="privacy-title">
            {lang === 'ar' ? t('privacy.titleAr') : t('privacy.titleEn')}
          </h1>
          <p {...alternateTitleProps}>
            {lang === 'ar' ? t('privacy.titleEn') : t('privacy.titleAr')}
          </p>
          <p className={styles.intro}>{t('privacy.intro')}</p>
          <div className={styles.updated}>
            <span>{t('privacy.updatedLabel')}</span>
            <time dateTime="2026-12-07">{t('privacy.updatedDate')}</time>
          </div>
        </div>
        <div className={styles.heroOrb} aria-hidden="true">
          <span />
          <i />
          <b />
        </div>
      </section>

      <div className={styles.contentWrap}>
        <div className={styles.mobileContents}>
          <details>
            <summary>
              {t('privacy.mobileContents')}
              <span aria-hidden="true">⌄</span>
            </summary>
            <nav aria-label={t('privacy.contentsLabel')}>
              {renderLinks(true)}
            </nav>
          </details>
        </div>
        <aside className={styles.sidebar}>
          <h2 className={styles.contentsTitle}>{t('privacy.contents')}</h2>
          <nav aria-label={t('privacy.contentsLabel')}>{renderLinks()}</nav>
        </aside>
        <div className={styles.termsBody}>
          {SECTION_IDS.map((id, index) => {
            const paragraphs = String(
              t(`privacy.section.${index + 1}.body`),
            ).split('\n\n');
            const sectionProps = {
              as: 'section',
              id,
              'aria-labelledby': `${id}-title`,
              delay: (index % 3) * 55,
              className: styles.article,
            };
            return (
              <Reveal key={id} {...sectionProps}>
                <span className={styles.sectionNumber}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h2 id={`${id}-title`}>
                    {t(`privacy.section.${index + 1}.title`)}
                  </h2>
                  {paragraphs.map((paragraph, paragraphIndex) => (
                    <p key={`${id}-${paragraphIndex}`}>
                      {renderLinkedParagraph(paragraph)}
                    </p>
                  ))}
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
      <button {...backToTopProps}>
        <span aria-hidden="true">↑</span>
        {t('privacy.backToTop')}
      </button>
    </main>
  );
}
