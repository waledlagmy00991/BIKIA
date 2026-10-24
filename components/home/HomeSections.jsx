import fs from 'node:fs';
import path from 'node:path';
import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { searchListings } from '@/lib/listings/listings';
import { STATS, STATS_ARE_DEMO } from '@/lib/home/stats';
import BuyerSeller from './BuyerSeller';
import CountUp from './CountUp';
import HomeIcon from './homeIcons';
import Reveal from './Reveal';
import styles from './HomeSections.module.css';

/*
   Homepage sections below the hero (server components; text comes from lib/i18n/dictionaries.js, 'h.*' keys).
   Every link points at a route that exists: /listings (with its real ?category= and ?q= filters), /auctions, /register, /#about.
   Nothing here pretends to be live data: stats are flagged as demo values, listings come from lib/listings/listings.js (empty
   until a data source is connected) and the auctions block is a promotion, not a list of auctions.
*/

/* start config */
// `image` is a path under /public. Metal and Industrial are crops of the site's own scrap-yard photo; the others are vector
// illustrations. Replace any of them with a real photo by changing the path (4:3 works best).
// Wood and Industrial have no category filter in the Listings page, so they use its free-text search (?q=).
const MATERIALS = [
  { id: 'metal', image: '/images/home/metal.webp', href: '/listings?category=metals' },
  { id: 'plastic', image: '/images/home/plastic.svg', href: '/listings?category=plastics' },
  { id: 'paper', image: '/images/home/paper.svg', href: '/listings?category=paper' },
  { id: 'wood', image: '/images/home/wood.svg', href: '/listings?q=wood' },
  { id: 'ewaste', image: '/images/home/electronics.svg', href: '/listings?category=electronics' },
  { id: 'industrial', image: '/images/home/industrial.webp', href: '/listings?q=industrial' },
];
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
/* end config */

function Head({ eyebrow, title, sub, id, children }) {
  return (
    <Reveal className={styles.head}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={id} className={styles.title}>{title}</h2>
      {sub && <p className={styles.sub}>{sub}</p>}
      {children}
    </Reveal>
  );
}

/** A: impact statistics */
export async function StatsSection() {
  const t = await getT();
  return (
    <section className={styles.section} aria-labelledby="stats-title">
      <span className={`${styles.blob} ${styles.blobA}`} aria-hidden />
      <div className={styles.container}>
        <Head id="stats-title" eyebrow={t('h.stats.eyebrow')} title={t('h.stats.title')}>
          {STATS_ARE_DEMO && <span className={styles.demoTag}>{t('h.stats.demo')}</span>}
        </Head>
        <ul className={styles.statGrid}>
          {STATS.map((s, i) => (
            <Reveal as="li" key={s.id} delay={i * 90} className={styles.statCard}>
              <span className={styles.statIcon}><HomeIcon name={s.icon} /></span>
              <CountUp value={s.value} unit={s.unit === 'tonnes' ? ` ${t('h.stats.tonnes')}` : undefined} />
              <span className={styles.statLabel}>{t(`h.stats.${s.id}`)}</span>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** B: explore materials */
export async function MaterialsSection() {
  const t = await getT();
  return (
    <section className={`${styles.section} ${styles.alt}`} aria-labelledby="mat-title">
      <div className={styles.container}>
        <Head id="mat-title" eyebrow={t('h.mat.eyebrow')} title={t('h.mat.title')} sub={t('h.mat.sub')} />
        <ul className={styles.matGrid}>
          {MATERIALS.map((m, i) => (
            <Reveal as="li" key={m.id} delay={(i % 3) * 90} className={styles.matItem}>
              <Link href={m.href} className={styles.matCard}>
                <img className={styles.matImg} src={m.image} width="800" height="600" alt="" loading="lazy" decoding="async" />
                <span className={styles.matShade} aria-hidden />
                <span className={styles.matBody}>
                  <span className={styles.matTitle}>{t(`h.mat.${m.id}.title`)}</span>
                  <span className={styles.matText}>{t(`h.mat.${m.id}.text`)}</span>
                </span>
                <span className={styles.matGo} aria-label={t('h.mat.browse')}><HomeIcon name="arrow" size={20} className={styles.flip} /></span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** C: featured listings (real data only; honest empty state until a source exists) */
export async function FeaturedSection() {
  const t = await getT();
  const listings = (await searchListings({})).slice(0, 6);
  return (
    <section className={styles.section} aria-labelledby="feat-title">
      <div className={styles.container}>
        <Head id="feat-title" eyebrow={t('h.feat.eyebrow')} title={t('h.feat.title')} sub={t('h.feat.sub')} />
        {listings.length > 0 ? (
          <>
            <ul className={styles.listGrid}>
              {listings.map((l, i) => (
                <Reveal as="li" key={l.id} delay={(i % 3) * 90} className={styles.listItem}>
                  <Link href={l.href} className={styles.listCard}>
                    <span className={styles.listMedia}>
                      {l.image ? <img src={l.image} alt="" loading="lazy" decoding="async" /> : <HomeIcon name="boxes" size={44} />}
                    </span>
                    <span className={styles.listBody}>
                      {l.category && <span className={styles.tag}>{t(`listings.cat.${l.category}`)}</span>}
                      <span className={styles.listTitle}>{l.title}</span>
                      <span className={styles.listMeta}>
                        {l.priceLabel && <span className={styles.price}>{l.priceLabel}</span>}
                        {l.quantity && <span><HomeIcon name="weight" size={16} />{l.quantity}</span>}
                        {l.location && <span><HomeIcon name="pin" size={16} />{l.location}</span>}
                      </span>
                      <span className={styles.listCta}>{t('h.feat.view')}<HomeIcon name="arrow" size={16} className={styles.flip} /></span>
                    </span>
                  </Link>
                </Reveal>
              ))}
            </ul>
            <Link href="/listings" className={styles.linkAll}>{t('h.feat.all')}<HomeIcon name="arrow" size={18} className={styles.flip} /></Link>
          </>
        ) : (
          <Reveal className={styles.emptyCard}>
            <span className={styles.emptyOrb}><HomeIcon name="boxes" size={34} /></span>
            <h3>{t('h.feat.emptyTitle')}</h3>
            <p>{t('h.feat.emptyText')}</p>
            <Link href="/listings" className={styles.btnOutline}>{t('h.feat.emptyCta')}<HomeIcon name="arrow" size={18} className={styles.flip} /></Link>
          </Reveal>
        )}
      </div>
    </section>
  );
}

/** D: how it works */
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

/** E: why BIKIA. Keeps id="about" (the navbar's About Us link and scroll highlight point here) */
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
              <span className={styles.featIcon}><HomeIcon name={f.icon} /></span>
              <h3>{t(`h.why.${f.id}.title`)}</h3>
              <p>{t(`h.why.${f.id}.text`)}</p>
            </Reveal>
          ))}
        </ul>
        <Reveal as="p" className={styles.note}>
          {t('home.note')} <Link href="/register">{t('home.noteLink')}</Link>
        </Reveal>
      </div>
    </section>
  );
}

/** F: auctions highlight (promotion only: no fake auctions, bids or timers) */
export async function AuctionsSection() {
  const t = await getT();
  return (
    <section className={`${styles.section} ${styles.alt}`} aria-labelledby="auc-title">
      <div className={`${styles.container} ${styles.aucWrap}`}>
        <Reveal className={styles.aucText}>
          <span className={styles.badge}><HomeIcon name="gavel" size={16} />{t('h.auc.badge')}</span>
          <p className={styles.eyebrow}>{t('h.auc.eyebrow')}</p>
          <h2 id="auc-title" className={styles.title}>{t('h.auc.title')}</h2>
          <p className={styles.sub}>{t('h.auc.text')}</p>
          <Link href="/auctions" className={styles.btnSolid}>{t('h.auc.cta')}<HomeIcon name="arrow" size={18} className={styles.flip} /></Link>
        </Reveal>
        <Reveal delay={120} className={styles.aucMedia}>
          <img src="/images/home/auction-yard.webp" width="1400" height="594" alt="" loading="lazy" decoding="async" />
        </Reveal>
      </div>
    </section>
  );
}

/** G: call to action */
export async function CtaSection() {
  const t = await getT();
  return (
    <section className={styles.ctaSection} aria-labelledby="cta-title">
      <Reveal className={styles.cta}>
        <span className={`${styles.ctaOrb} ${styles.ctaOrbA}`} aria-hidden />
        <span className={`${styles.ctaOrb} ${styles.ctaOrbB}`} aria-hidden />
        <h2 id="cta-title">{t('h.cta.title')}</h2>
        <p>{t('h.cta.text')}</p>
        <div className={styles.ctaActions}>
          <Link href="/register" className={styles.btnLime}>{t('h.cta.primary')}<HomeIcon name="arrow" size={18} className={styles.flip} /></Link>
          <Link href="/listings" className={styles.btnGhost}>{t('h.cta.secondary')}</Link>
        </div>
      </Reveal>
    </section>
  );
}

/**
 * Buyer / Seller explainer. The two role pictures are looked up in public/images/home/ as buyer.* and seller.*
 * (webp, jpg, jpeg, png or avif). Drop the files there and they appear on the next build/restart, no code change needed.
 * Until a file exists that role shows a branded placeholder card instead of a broken image.
 */
const IMAGE_EXTS = ['webp', 'jpg', 'jpeg', 'png', 'avif'];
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
