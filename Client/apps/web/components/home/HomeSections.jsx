import fs from 'node:fs';
import path from 'node:path';
import { getT } from '@/lib/i18n/server';
import CtaContent from './CtaContent';
import BuyerSeller from './BuyerSeller';
import HomeIcon from './HomeIcons';
import Reveal from './Reveal';
import styles from './HomeSections.module.css';

const STEPS = [
  { id: 's1', icon: 'search' },
  { id: 's2', icon: 'upload' },
  { id: 's3', icon: 'truck' },
  { id: 's4', icon: 'check' },
];
const FEATURES = [
  { id: 'f1', icon: 'users' },
  { id: 'f2', icon: 'recycle' },
  { id: 'f3', icon: 'search' },
  { id: 'f4', icon: 'boxes' },
  { id: 'f5', icon: 'shield' },
];

const IMAGE_EXTS = ['webp', 'jpg', 'jpeg', 'png', 'avif'];

function Head({ eyebrow, title, sub, id, children }) {
  return (
    <Reveal className={styles.head}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      {sub && <p className={styles.sub}>{sub}</p>}
      {children}
    </Reveal>
  );
}

export async function HowSection() {
  const t = await getT();
  return (
    <section className={`${styles.section} ${styles.alt}`} aria-labelledby="how-title">
      <div className={styles.container}>
        <Head id="how-title" eyebrow={t('h.how.eyebrow')} title={t('h.how.title')} />
        <ol className={styles.steps}>
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.id} delay={i * 120} className={styles.step}>
              <span className={styles.stepNode}>
                <HomeIcon name={s.icon} size={26} />
                <i className={styles.stepNum}>{i + 1}</i>
              </span>
              <h3>{t(`h.how.${s.id}.title`)}</h3>
              <p>{t(`h.how.${s.id}.text`)}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

export async function WhySection() {
  const t = await getT();
  return (
    <section id="about" className={styles.section} aria-labelledby="about-title">
      <span className={`${styles.blob} ${styles.blobB}`} aria-hidden />
      <div className={styles.container}>
        <Head id="about-title" eyebrow={t('home.aboutEyebrow')} title={t('home.aboutTitle')} />
        <ul className={styles.featGrid}>
          {FEATURES.map((f, i) => (
            <Reveal as="li" key={f.id} delay={(i % 3) * 90} className={`${styles.featCard} ${i > 2 ? styles.featWide : ''}`}>
              <span className={styles.featIcon}>
                <HomeIcon name={f.icon} />
              </span>
              <h3>{t(`h.why.${f.id}.title`)}</h3>
              <p>{t(`h.why.${f.id}.text`)}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export async function CtaSection() {
  const t = await getT();
  return (
    <section className={styles.ctaSection} aria-labelledby="cta-title">
      <Reveal className={styles.cta}>
        <span className={`${styles.ctaOrb} ${styles.ctaOrbA}`} aria-hidden />
        <span className={`${styles.ctaOrb} ${styles.ctaOrbB}`} aria-hidden />
        <h2 id="cta-title">{t('h.cta.title')}</h2>
        <CtaContent />
      </Reveal>
    </section>
  );
}

function findRoleImage(role) {
  const dir = path.join(process.cwd(), 'public', 'images', 'home');
  const ext = IMAGE_EXTS.find((e) => fs.existsSync(path.join(dir, `${role}.${e}`)));
  return ext ? `/images/home/${role}.${ext}` : null;
}

export async function BuyerSellerSection() {
  const images = { buyer: findRoleImage('buyer'), seller: findRoleImage('seller') };
  return (
    <section className={`${styles.section} ${styles.divided}`} aria-label="Buyers and sellers">
      <div className={styles.container}>
        <Reveal>
          <BuyerSeller images={images} />
        </Reveal>
      </div>
    </section>
  );
}
