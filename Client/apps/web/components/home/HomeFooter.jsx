import Link from 'next/link';
import BikiaLogo from '@/components/brand/BikiaLogo';
import { getT } from '@/lib/i18n/server';
import styles from './HomeSections.module.css';

const COLUMNS = [
  {
    title: 'h.foot.explore',
    links: [
      { href: '/', label: 'nav.home' },
      { href: '/#about', label: 'nav.about' },
    ],
  },
  {
    title: 'h.foot.market',
    links: [
      { href: '/listings', label: 'nav.listings' },
      { href: '/auctions', label: 'nav.auctions' },
    ],
  },
  {
    title: 'h.foot.account',
    links: [
      { href: '/login', label: 'nav.login' },
      { href: '/register', label: 'nav.register' },
    ],
  },
];

export default async function HomeFooter() {
  const t = await getT();
  return (
    <footer className={styles.footer}>
      <div className={styles.footGrid}>
        <div className={styles.footBrand}>
          <Link href="/" className={styles.footLogo} aria-label={t('nav.logoLabel')}>
            <BikiaLogo />
          </Link>
          <p>{t('h.foot.about')}</p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} className={styles.footCol} aria-label={t(c.title)}>
            <h3>{t(c.title)}</h3>
            <ul>
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href}>{t(l.label)}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={styles.footBar}>
        <span>
          © {new Date().getFullYear()} BIKIA. {t('h.foot.rights')}
        </span>
        <span>{t('home.footer')}</span>
      </div>
    </footer>
  );
}
