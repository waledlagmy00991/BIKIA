import FlairButton from '@/components/ui/FlairButton';
import { getT } from '@/lib/i18n/server';
import { AuctionsSection, BuyerSellerSection, CtaSection, FeaturedSection, HowSection, MaterialsSection, StatsSection, WhySection } from './HomeSections';
import HomeFooter from './HomeFooter';
import styles from './HomePage.module.css';

/**
 * The landing page at "/": the hero (unchanged), then the marketplace sections and footer from HomeSections.jsx / HomeFooter.jsx.
 * Server-rendered in the visitor's language; the site-wide navbar (components/navbar) sits above it. The hero's own motion is a
 * gentle image reveal and a staggered fade-in of the text, both switched off for people who prefer reduced motion.
 */
export default async function HomePage() {
  const t = await getT();
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        {/* A real photograph. The WebP files are the same picture, just lighter; the JPEG is the fallback. */}
        <picture>
          <source type="image/webp" srcSet="/images/scrap-yard-768.webp 768w, /images/scrap-yard.webp 1376w" sizes="100vw" />
          <img
            className={styles.photo}
            src="/images/scrap-yard.jpg"
            width="1376" height="768"
            alt={t('home.imageAlt')}
            fetchPriority="high" decoding="async"
          />
        </picture>
        <div className={styles.shade} aria-hidden />

        <div className={styles.copy}>
          <p className={styles.eyebrow}>{t('home.eyebrow')}</p>
          <h1 className={styles.title}>{t('home.title1')} <span>{t('home.title2')}</span></h1>
          <p className={styles.lead}>{t('home.lead')}</p>
          <div className={styles.actions}>
            <a href="#about" className={styles.primary}>{t('home.explore')}</a>
            <FlairButton href="/login" className={styles.secondary}>{t('home.login')}</FlairButton>
          </div>
        </div>
      </section>

      {/* everything below the hero: components/home/HomeSections.jsx and HomeFooter.jsx */}
      <StatsSection />
      <MaterialsSection />
      <FeaturedSection />
      <HowSection />
      <BuyerSellerSection />
      <WhySection />
      <AuctionsSection />
      <CtaSection />
      <HomeFooter />
    </div>
  );
}
