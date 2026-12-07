import Link from 'next/link';
import { cookies } from 'next/headers';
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
      { href: '/terms-and-conditions', label: 'terms.footerLink' },
      { href: '/privacy-policy', label: 'privacy.footerLink' },
    ],
  },
];

const GUEST_ACCOUNT_LINKS = [
  { href: '/login', label: 'nav.login' },
  { href: '/register', label: 'nav.register' },
];

const MEMBER_ACCOUNT_LINKS = [
  { href: '/dashboard?section=home', label: 'nav.dashboard' },
  { href: '/dashboard?section=profile', label: 'nav.myProfile' },
];

function tokenPayload(token) {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export default async function HomeFooter() {
  const t = await getT();
  const store = await cookies();
  const payload = tokenPayload(store.get('bikia_access_token')?.value ?? '');
  const signedIn = Boolean(payload?.userId ?? payload?.sub);
  const columns = [
    ...COLUMNS,
    {
      title: 'h.foot.account',
      links: signedIn ? MEMBER_ACCOUNT_LINKS : GUEST_ACCOUNT_LINKS,
    },
  ];
  return (
    <footer className={styles.footer}>
      <div className={styles.footGrid}>
        <div className={styles.footBrand}>
          <Link href="/" className={styles.footLogo} aria-label={t('nav.logoLabel')}>
            <BikiaLogo />
          </Link>
          <p>{t('h.foot.about')}</p>
        </div>
        {columns.map((c) => (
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
