'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ensureAccessToken, getAccessToken } from '@/api/client';
import BikiaLogo from '@/components/brand/BikiaLogo';
import { usePreferences } from '@/components/providers/PreferencesProvider';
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
    links: [],
  },
];

export default function HomeFooter() {
  const { t } = usePreferences();
  const [authState, setAuthState] = useState('checking');

  useEffect(() => {
    let alive = true;
    const syncAuth = async () => {
      const token = (await ensureAccessToken()) || getAccessToken();
      if (alive) setAuthState(token ? 'authenticated' : 'guest');
    };
    syncAuth();
    window.addEventListener('bikia-auth-change', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      alive = false;
      window.removeEventListener('bikia-auth-change', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const accountLinks = authState === 'authenticated'
    ? [
        { href: '/dashboard', label: 'nav.dashboard' },
        { href: '/dashboard?section=profile', label: 'nav.profile' },
      ]
    : authState === 'guest'
      ? [
          { href: '/register', label: 'nav.register' },
          { href: '/login', label: 'nav.login' },
        ]
      : [];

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
              {(c.title === 'h.foot.account' ? accountLinks : c.links).map((l) => (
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
