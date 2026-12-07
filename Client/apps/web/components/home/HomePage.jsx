import { Suspense } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { getT } from '@/lib/i18n/server';
import {
  AuctionsSection,
  FeaturedSection,
  MaterialsSection,
  StatsSection,
} from './HomeLiveSections';
import {
  BuyerSellerSection,
  CtaSection,
  HowSection,
  WhySection,
} from './HomeSections';
import styles from './HomePage.module.css';

export default async function HomePage() {
  const t = await getT();
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <picture>
          <source type="image/webp" srcSet="/images/scrap-yard-768.webp 768w, /images/scrap-yard.webp 1376w" sizes="100vw" />
          <img className={styles.photo} src="/images/scrap-yard.jpg" width="1376" height="768" alt={t('home.imageAlt')} fetchPriority="high" decoding="async" />
        </picture>
        <div className={styles.shade} aria-hidden />

        <div className={styles.copy}>
          <p className={styles.eyebrow}>{t('home.eyebrow')}</p>
          <h1 className={styles.title}>
            {t('home.title1')} <span>{t('home.title2')}</span>
          </h1>
          <p className={styles.lead}>{t('home.lead')}</p>
          <div className={styles.actions}>
            <FlairButton href="#about" className={styles.primary}>
              {t('home.explore')}
            </FlairButton>
          </div>
        </div>
      </section>

      <Suspense fallback={null}><StatsSection /></Suspense>
      <Suspense fallback={null}><MaterialsSection /></Suspense>
      <Suspense fallback={null}><FeaturedSection /></Suspense>
      <Suspense fallback={null}><HowSection /></Suspense>
      <Suspense fallback={null}><BuyerSellerSection /></Suspense>
      <Suspense fallback={null}><WhySection /></Suspense>
      <Suspense fallback={null}><AuctionsSection /></Suspense>
      <Suspense fallback={null}><CtaSection /></Suspense>
    </div>
  );
}
