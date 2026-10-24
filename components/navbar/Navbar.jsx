'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import BikiaLogo from '@/components/brand/BikiaLogo';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { Icon } from './icons';
import LanguageSwitch from './LanguageSwitch';
import { NotificationsBody, NotificationsMenu, PROFILE_ITEMS, ProfileMenu, ProfileRow } from './NavMenus';
import ThemeToggle from './ThemeToggle';
import styles from './Navbar.module.css';

/* start config */
// Account screens have their own full-screen design, so the navbar is not rendered on them (the check runs during
// server rendering too, so the navbar never flashes on /login).
const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

// Only the Home page has a full-bleed hero photo, so only there the bar starts transparent and turns to glass on scroll.
const CLEAR_ON_TOP_ROUTES = ['/'];

// Page links, in display order. Search lives on the Listings page itself (a search field + category filters), not in the bar.
const ITEMS = [
  { id: 'home', href: '/', labelKey: 'nav.home', icon: 'home' },
  { id: 'about', href: '/#about', labelKey: 'nav.about', icon: 'about' },
  { id: 'listings', href: '/listings', labelKey: 'nav.listings', icon: 'listings' },
  { id: 'auctions', href: '/auctions', labelKey: 'nav.auctions', icon: 'auctions' },
];
/* end config */

/* start component */
/**
 * The single site-wide navbar: a full-width bar. Left to right: logo, language switch, theme button, Home, About Us, Listings,
 * Auctions (icon + label), then the Notifications and Profile icon buttons (dropdowns when signed in; the profile icon opens /login otherwise).
 * Surface modes (data-surface): "clear" = transparent at the top of the Home page, "glass" = translucent blur once the visitor
 * scrolls past the hero, "solid" = the dark-green bar used on every other page. Only colours change between modes, never size.
 * Below 860px the bar keeps logo, language, theme and menu; the links and account items move into a sheet.
 * `authenticated` comes from the server (the session cookie is HttpOnly). Logout posts to the existing /api/auth/logout route.
 */
export default function Navbar({ authenticated = false }) {
  const { t } = usePreferences();
  const pathname = usePathname();
  const [open, setOpen] = useState(false); // mobile sheet
  const [menu, setMenu] = useState(null); // open dropdown id: 'notifications-menu' | 'profile-menu' | null
  const [notifOpen, setNotifOpen] = useState(false); // notifications accordion inside the sheet
  const [aboutInView, setAboutInView] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const burgerRef = useRef(null);

  const clearOnTop = CLEAR_ON_TOP_ROUTES.includes(pathname);

  // Home only: switch to glass once the visitor is past (most of) the hero. Light rAF-throttled scroll listener.
  useEffect(() => {
    if (!clearOnTop) { setScrolled(false); return undefined; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const threshold = Math.max(80, Math.min(window.innerHeight, 900) - 140); // hero is min(100svh, 900px) tall
      setScrolled(window.scrollY > threshold);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [clearOnTop]);

  // everything closes on route change
  useEffect(() => { setOpen(false); setMenu(null); setNotifOpen(false); }, [pathname]);

  // mobile sheet: Escape, leaving mobile width, no page scroll behind it
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); burgerRef.current?.focus(); } };
    const mq = window.matchMedia('(min-width: 860px)');
    const onMq = () => { if (mq.matches) setOpen(false); };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onMq);
      document.body.style.overflow = '';
    };
  }, [open]);

  // dropdowns: close on outside click and on Escape (focus returns to the button that opened it)
  useEffect(() => {
    if (!menu) return undefined;
    const onDown = (e) => { if (!e.target.closest?.('[data-dropdown]')) setMenu(null); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      document.getElementById(`${menu}-trigger`)?.focus();
      setMenu(null);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menu]);

  // on the Home page, mark "About Us" while its section is in the middle of the screen
  useEffect(() => {
    setAboutInView(false);
    if (pathname !== '/') return undefined;
    const el = document.getElementById('about');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([entry]) => setAboutInView(entry.isIntersecting), { rootMargin: '-45% 0px -50% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [pathname]);

  if (AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;

  const isActive = (id) => {
    if (id === 'home') return pathname === '/' && !aboutInView;
    if (id === 'about') return pathname === '/' && aboutInView;
    return pathname === `/${id}` || pathname.startsWith(`/${id}/`);
  };
  const close = () => setOpen(false);
  const surface = clearOnTop ? (scrolled ? 'glass' : 'clear') : 'solid';

  return (
    <>
      <header className={styles.bar} data-surface={surface} data-open={open || undefined}>
        <div className={styles.row}>
          {/* start: logo, language, theme */}
          <div className={styles.start}>
            <Link href="/" className={styles.logo} aria-label={t('nav.logoLabel')} onClick={close}><BikiaLogo /></Link>
            <LanguageSwitch />
            <ThemeToggle />
          </div>

          {/* page links: icon + label, green underline on the current page */}
          <nav className={styles.nav} aria-label={t('nav.main')}>
            <ul>
              {ITEMS.map((it) => (
                <li key={it.id}>
                  <Link href={it.href} className={styles.navLink} data-active={isActive(it.id) || undefined} aria-current={isActive(it.id) ? 'page' : undefined}>
                    <Icon name={it.icon} size={18} />
                    <span>{t(it.labelKey)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* end: notifications + profile (icon only), hamburger on small screens */}
          <div className={styles.end}>
            <div className={styles.wideOnly}>
              <NotificationsMenu open={menu === 'notifications-menu'} onToggle={setMenu} />
            </div>
            <div className={styles.wideOnly}>
              {authenticated ? (
                <ProfileMenu open={menu === 'profile-menu'} onToggle={setMenu} pathname={pathname} onNavigate={() => setMenu(null)} />
              ) : (
                /* not signed in: the profile icon leads to the existing sign-in page */
                <Link href="/login" className={`${styles.bubble} ${styles.avatar}`} aria-label={t('nav.profile')}>
                  <Icon name="user" />
                  <span className={`${styles.tip} ${styles.tipEnd}`} aria-hidden>{t('nav.profile')}</span>
                </Link>
              )}
            </div>
            <button ref={burgerRef} type="button" className={`${styles.bubble} ${styles.burger}`} aria-expanded={open} aria-controls="site-menu" aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')} onClick={() => setOpen((v) => !v)}>
              <span /><span /><span />
            </button>
          </div>
        </div>

        {/* small screens: every destination and the account items, in a sheet under the bar */}
        <div id="site-menu" className={styles.sheet} data-open={open || undefined}>
          <nav aria-label={t('nav.main')}>
            <ul>
              {ITEMS.map((it) => (
                <li key={it.id}>
                  <Link href={it.href} className={styles.sheetLink} data-active={isActive(it.id) || undefined} aria-current={isActive(it.id) ? 'page' : undefined} onClick={close}>
                    <span className={styles.sheetIcon}><Icon name={it.icon} /></span>{t(it.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.sheetAccount}>
            <button type="button" className={styles.sheetLink} aria-expanded={notifOpen} aria-controls="sheet-notifications" onClick={() => setNotifOpen((v) => !v)}>
              <span className={styles.sheetIcon}><Icon name="bell" /></span>{t('nav.notifications')}
              <Icon name="chevron" size={18} className={styles.sheetChevron} />
            </button>
            <div id="sheet-notifications" className={styles.sheetNotif} data-open={notifOpen || undefined}>
              <NotificationsBody />
            </div>
            {authenticated ? (
              <>
                {PROFILE_ITEMS.map((it) => (
                  <ProfileRow key={it.id} item={it} active={it.href && pathname.startsWith(it.href)} onNavigate={close} className={styles.sheetLink} tagClass={styles.sheetSoon} iconClass={styles.sheetIcon} />
                ))}
                <form action="/api/auth/logout" method="post" className={styles.formReset}>
                  <button type="submit" className={styles.ghostPill}><Icon name="logout" size={18} className={styles.flip} />{t('nav.signOut')}</button>
                </form>
              </>
            ) : (
              <Link href="/login" className={styles.sheetLink} onClick={close}><span className={styles.sheetIcon}><Icon name="user" /></span>{t('nav.profile')}</Link>
            )}
          </div>
        </div>
      </header>
      <div className={styles.scrim} data-open={open || undefined} onClick={close} aria-hidden />
    </>
  );
}
/* end component */
