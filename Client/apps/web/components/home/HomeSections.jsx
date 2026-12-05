import fs from 'node:fs';
import path from 'node:path';
import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { auctionState } from '@bikia/catalog/auctions';
import { listAuctions } from '@/lib/auctions/backend';
import { getFilterOptions, searchListings } from '@/lib/listings/backend';
import CtaContent from './CtaContent';
import { getHomeStats } from '@/lib/home/stats';
import BuyerSeller from './BuyerSeller';
import CountUp from './CountUp';
import HomeIcon from './HomeIcons';
import StatChart from './StatChart';
import Reveal from './Reveal';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './HomeSections.module.css';

const MATERIALS = [
  { id: 'metal', name: 'Metals', image: '/images/home/metal.png' },
  { id: 'plastic', name: 'Plastic', image: '/images/home/plastic.webp' },
  { id: 'paper', name: 'Paper & Cardboard', image: '/images/home/paper.png' },
  { id: 'wood', name: 'Wood', image: '/images/home/wood.jpg' },
  { id: 'leather', name: 'Leather', image: '/images/home/leather.jpg' },
  { id: 'glass', name: 'Glass', image: '/images/home/glass.jpg' },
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

export async function StatsSection() {
  const t = await getT();
  const stats = await getHomeStats();
  return (
    <section className={styles.section} aria-labelledby="stats-title">
      <span className={`${styles.blob} ${styles.blobA}`} aria-hidden />
      <div className={styles.container}>
        <Head id="stats-title" eyebrow={t('h.stats.eyebrow')} title={t('h.stats.title')} />
        {stats.length ? (
          <ul className={styles.statGrid}>
            {stats.map((s, i) => (
              <Reveal as="li" key={s.id} delay={i * 90} className={styles.statCard}>
                <span className={styles.statIcon}>
                  <HomeIcon name={s.icon} />
                </span>
                <CountUp value={s.value} />
                <span className={styles.statLabel}>{t(`h.stats.${s.id}`)}</span>
                <StatChart series={s.series} trend={s.trend} t={t} />
              </Reveal>
            ))}
          </ul>
        ) : (
          <Reveal className={styles.emptyCard}>
            <span className={styles.emptyOrb}>
              <HomeIcon name="recycle" size={34} />
            </span>
            <h3>{t('h.stats.emptyTitle')}</h3>
            <p>{t('h.stats.emptyText')}</p>
          </Reveal>
        )}
      </div>
    </section>
  );
}

export async function MaterialsSection() {
  const t = await getT();
  const { categories } = await getFilterOptions();

  const hrefFor = (name) => {
    const match = categories.find((c) => !c.parentCategoryId && c.name?.toLowerCase() === name.toLowerCase());
    return match ? `/listings?category=${encodeURIComponent(match.id)}` : '/listings';
  };
  return (
    <section className={`${styles.section} ${styles.alt}`} aria-labelledby="mat-title">
      <div className={styles.container}>
        <Head id="mat-title" eyebrow={t('h.mat.eyebrow')} title={t('h.mat.title')} sub={t('h.mat.sub')} />
        <ul className={styles.matGrid}>
          {MATERIALS.map((m, i) => (
            <Reveal as="li" key={m.id} delay={(i % 3) * 90} className={styles.matItem}>
              <div className={styles.matCard}>
                <img className={styles.matImg} src={m.image} width="800" height="600" alt="" loading="lazy" decoding="async" />
                <span className={styles.matShade} aria-hidden />
                <span className={styles.matBody}>
                  <span className={styles.matTitle}>{t(`h.mat.${m.id}.title`)}</span>
                  <span className={styles.matText}>{t(`h.mat.${m.id}.text`)}</span>
                </span>
                <a href={hrefFor(m.name)} className={styles.matHit} tabIndex={-1} aria-hidden />
                <FlairButton href={hrefFor(m.name)} className={styles.matGo} aria-label={t('h.mat.browse')}>
                  <HomeIcon name="arrow" size={20} className={styles.flip} />
                </FlairButton>
              </div>
            </Reveal>
          ))}
        </ul>
        <div className={styles.matMore}>
          <FlairButton href="/listings" className={styles.btnSolid}>
            {t('h.mat.all')}
            <HomeIcon name="arrow" size={18} className={styles.flip} />
          </FlairButton>
        </div>
      </div>
    </section>
  );
}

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
              {listings.map((l, i) => {
                const cover = l.images?.[0] || l.image;
                const catKey = `listings.cat.${l.category}`;
                const catLabel = l.category ? (t(catKey) !== catKey ? t(catKey) : l.category) : '';
                const priceLabel = l.priceLabel || (l.price ? `${l.price} ${t('auc.unit.egp')}${l.unit ? ` / ${l.unit}` : ''}` : '');
                return (
                  <Reveal as="li" key={l.id} delay={(i % 3) * 90} className={styles.listItem}>
                    <Link href={l.href} className={styles.listCard}>
                      <span className={styles.listMedia}>
                        {cover ? <img src={cover} alt={l.title || ''} loading="lazy" decoding="async" /> : <HomeIcon name="boxes" size={44} />}
                      </span>
                      <span className={styles.listBody}>
                        {catLabel && <span className={styles.tag}>{catLabel}</span>}
                        <span className={styles.listTitle}>{l.title}</span>
                        <span className={styles.listMeta}>
                          {priceLabel && <span className={styles.price}>{priceLabel}</span>}
                          {l.quantity && (
                            <span>
                              <HomeIcon name="weight" size={16} />
                              {t('listings.quantity')}: {l.quantity}
                            </span>
                          )}
                          {l.location && (
                            <span>
                              <HomeIcon name="pin" size={16} />
                              {l.location}
                            </span>
                          )}
                        </span>
                        <span className={styles.listCta}>
                          {t('h.feat.view')}
                          <HomeIcon name="arrow" size={16} className={styles.flip} />
                        </span>
                      </span>
                    </Link>
                  </Reveal>
                );
              })}
            </ul>
            <Link href="/listings" className={styles.linkAll}>
              {t('h.feat.all')}
              <HomeIcon name="arrow" size={18} className={styles.flip} />
            </Link>
          </>
        ) : (
          <Reveal className={styles.emptyCard}>
            <span className={styles.emptyOrb}>
              <HomeIcon name="boxes" size={34} />
            </span>
            <h3>{t('h.feat.emptyTitle')}</h3>
            <p>{t('h.feat.emptyText')}</p>
            <FlairButton href="/listings" className={styles.btnOutline}>
              {t('h.feat.emptyCta')}
              <HomeIcon name="arrow" size={18} className={styles.flip} />
            </FlairButton>
          </Reveal>
        )}
      </div>
    </section>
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

export async function AuctionsSection() {
  const t = await getT();
  const now = Date.now();
  const auctions = (await listAuctions(now)).slice(0, 6);

  if (auctions.length > 0) {
    return (
      <section className={`${styles.section} ${styles.alt}`} aria-labelledby="auc-title">
        <div className={styles.container}>
          <Head id="auc-title" eyebrow={t('h.auc.eyebrow')} title={t('h.auc.title')} />
          <ul className={styles.listGrid}>
            {auctions.map((auction, i) => {
              const state = auctionState(auction, now);
              const cover = auction.image || auction.images?.[0];
              const price = `${Number(auction.currentBid ?? 0).toLocaleString('en-US')} ${t('auc.unit.egp')}`;
              return (
                <Reveal as="li" key={auction.id} delay={(i % 3) * 90} className={styles.listItem}>
                  <Link href={`/auctions/${auction.id}`} className={styles.listCard}>
                    <span className={styles.listMedia}>
                      {cover ? <img src={cover} alt={auction.title || ''} loading="lazy" decoding="async" /> : <HomeIcon name="gavel" size={44} />}
                    </span>
                    <span className={styles.listBody}>
                      <span className={styles.tag}>
                        {auction.category} · {t(`auc.state.${state}`)}
                      </span>
                      <span className={styles.listTitle}>{auction.title}</span>
                      <span className={styles.listMeta}>
                        <span className={styles.price}>{price}</span>
                        <span>
                          <HomeIcon name="weight" size={16} />
                          {t('listings.quantity')}: {auction.quantity} {auction.unit}
                        </span>
                        {auction.location && (
                          <span>
                            <HomeIcon name="pin" size={16} />
                            {auction.location}
                          </span>
                        )}
                      </span>
                      <span className={styles.listCta}>
                        {t('auc.viewDetails')}
                        <HomeIcon name="arrow" size={16} className={styles.flip} />
                      </span>
                    </span>
                  </Link>
                </Reveal>
              );
            })}
          </ul>
          <Link href="/auctions" className={styles.linkAll}>
            {t('h.auc.cta')}
            <HomeIcon name="arrow" size={18} className={styles.flip} />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={`${styles.section} ${styles.alt}`} aria-labelledby="auc-title">
      <div className={`${styles.container} ${styles.aucWrap}`}>
        <Reveal className={styles.aucText}>
          <span className={styles.badge}>
            <HomeIcon name="gavel" size={16} />
            {t('h.auc.badge')}
          </span>
          <p className={styles.eyebrow}>{t('h.auc.eyebrow')}</p>
          <h2 id="auc-title" className={styles.title}>
            {t('h.auc.title')}
          </h2>
          <p className={styles.sub}>{t('h.auc.text')}</p>
          <FlairButton href="/auctions" className={styles.btnSolid}>
            {t('h.auc.cta')}
            <HomeIcon name="arrow" size={18} className={styles.flip} />
          </FlairButton>
        </Reveal>
        <Reveal delay={120} className={styles.aucMedia}>
          <img src="/images/home/auction-yard.webp" width="1400" height="594" alt="" loading="lazy" decoding="async" />
        </Reveal>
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
