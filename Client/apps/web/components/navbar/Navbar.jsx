'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ensureAccessToken, getAccessToken } from '@/api/client';
import { getSession } from '@/api/auth';
import { getSessionUser, submitLogout } from '@/lib/auth/client';
import BikiaLogo from '@/components/brand/BikiaLogo';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useUserNotificationsState } from '@/components/providers/UserNotificationsProvider';
import { isSupportNotification } from './notification-view';
import RoleBadge from '../../../Dashboard/components/shared/RoleBadge/RoleBadge';
import { Icon } from './Icons';
import LanguageSwitch from './LanguageSwitch';
import { NotificationsBody, NotificationsMenu, PROFILE_ITEMS, ProfileMenu, ProfileRow } from './NavMenus';
import { formatNotificationDate, getNotificationHref } from './notification-view';
import { getUnreadNotificationTargets } from './notification-targets';
import ThemeToggle from './ThemeToggle';
import FlairButton from '@bikia/ui/FlairButton';
import SupportChatWidget from '@/components/support/SupportChatWidget';
import { useChatUnread } from '@/components/chat/useChatUnread';
import styles from './Navbar.module.css';

const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];
const CLEAR_ON_TOP_ROUTES = ['/'];
const ITEMS = [
  { id: 'home', href: '/', labelKey: 'nav.home', icon: 'home' },
  { id: 'about', href: '/about', labelKey: 'nav.about', icon: 'about' },
  { id: 'listings', href: '/listings', labelKey: 'nav.listings', icon: 'listings' },
  { id: 'auctions', href: '/auctions', labelKey: 'nav.auctions', icon: 'auctions' },
];

function resolveNavbarRole(roles = []) {
  const list = Array.isArray(roles) ? roles : [roles];
  const normalized = list.map((item) => String(item ?? '').trim().toUpperCase()).filter(Boolean);
  if (normalized.some((r) => ['OWNER', 'OWNER_COMPANY', 'COMPANY_OWNER'].includes(r))) return 'COMPANY_OWNER';
  if (normalized.some((r) => ['ADMIN', 'ADMIN_COMPANY', 'COMPANY_ADMIN'].includes(r))) return 'COMPANY_ADMIN';
  if (normalized.some((r) => ['SITE_ADMIN', 'PLATFORM_ADMIN', 'ADMIN_WEBSITE'].includes(r))) return 'PLATFORM_ADMIN';
  if (normalized.some((r) => ['SUPPORT_TEAM', 'SUPPORT'].includes(r))) return 'SUPPORT';
  if (normalized.includes('SELLER') && normalized.includes('BUYER')) return 'SELLER_BUYER';
  if (normalized.includes('BUYER')) return 'BUYER';
  if (normalized.includes('DRIVER')) return 'DRIVER';
  if (normalized.includes('SELLER')) return 'SELLER';
  return normalized[0] ?? '';
}

export default function Navbar({ authenticated: initialAuthenticated = false, userName = '', role = '' }) {
  const [clientAuthed, setClientAuthed] = useState(false);
  const [sessionUser, setSessionUser] = useState(null);
  const notifications = useUserNotificationsState();

  useEffect(() => {
    let alive = true;
    const sync = async () => {
      const token = (await ensureAccessToken()) || getAccessToken();
      if (!alive) return;
      setClientAuthed(Boolean(token));
      if (!token) {
        setSessionUser(null);
        return;
      }
      const jwtUser = getSessionUser();
      const jwtRole = resolveNavbarRole(jwtUser?.roles);
      if (jwtRole) {
        setSessionUser((current) => current ?? { name: '', role: jwtRole, avatarUrl: '' });
      }
      getSession()
        .then((res) => {
          if (!alive) return;
          const user = res?.data?.user ?? res?.data ?? null;
          if (!user) return;
          setSessionUser({
            name: user.name ?? '',
            role: resolveNavbarRole(user.roles) || jwtRole,
            avatarUrl: user.avatarUrl ?? '',
          });
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener('bikia-auth-change', sync);
    window.addEventListener('bikia:profile-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      alive = false;
      window.removeEventListener('bikia-auth-change', sync);
      window.removeEventListener('bikia:profile-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const resolvedUserName = sessionUser?.name || userName;
  const resolvedRole = sessionUser?.role || role;
  const resolvedAvatar = sessionUser?.avatarUrl || '';

  const authenticated = initialAuthenticated || clientAuthed;
  const { t, lang } = usePreferences();
  const isSupportOnly = resolvedRole === 'SUPPORT';
  const notifItems = notifications.items.slice(0, 8).map((n) => {
    const isSupportNotif = isSupportNotification(n);
    const support = isSupportNotif && !isSupportOnly;
    return {
      id: n.id,
      title: n.localizedTitle || '',
      text: n.localizedMessage ?? n.message ?? '',
      time: formatNotificationDate(n.createdAt, lang),
      unread: !n.readAt,
      href: support ? null : (isSupportNotif
        ? `/dashboard?section=messages${n.resourceId ? `&ticket=${encodeURIComponent(n.resourceId)}` : ''}`
        : (getNotificationHref(n) ?? '/dashboard?section=notifications')),
      support,
      type: n.type ?? '',
      resourceType: n.resourceType ?? '',
    };
  });
  const markAllNotifications = () => notifications.markAllRead?.();
  const selectNotification = (item) => {
    if (item?.unread && item?.id) notifications.markRead?.(item.id);
  };
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeSection = searchParams.get('section') || 'home';
  const activeProfileHref = pathname.startsWith('/dashboard') ? `/dashboard?section=${activeSection}` : '';
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const burgerRef = useRef(null);
  const chatUnread = useChatUnread(authenticated);

  const clearOnTop = CLEAR_ON_TOP_ROUTES.includes(pathname);

  const surface = clearOnTop ? (scrolled ? 'glass' : 'clear') : 'solid';

  const { pages: unreadPages } = getUnreadNotificationTargets(notifications.items);
  const notificationsMenuProps = {
    open: menu === 'notifications-menu',
    onToggle: setMenu,
    items: notifItems,
    unreadCount: notifications.unreadCount,
    onSelect: selectNotification,
    onMarkAll: markAllNotifications,
    markAllPending: notifications.isPending?.('read-all'),
  };

  useEffect(() => {
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll;scrollbar-width:auto';
    probe.innerHTML = '<div style="height:400px"></div>';
    document.body.appendChild(probe);
    const width = 100 - probe.clientWidth;
    probe.remove();
    document.documentElement.style.setProperty('--sbw', `${width}px`);
  }, []);

  useEffect(() => {
    if (!clearOnTop) {
      setScrolled(false);
      document.querySelector('header')?.style.removeProperty('--bar-fade');
      return undefined;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const hero = document.querySelector('section[class*="hero"]');
      const threshold = hero ? hero.offsetHeight : Math.min(window.innerHeight, 900);
      setScrolled(window.scrollY >= threshold);
      const from = threshold * 0.55;
      const fade = Math.min(1, Math.max(0, (window.scrollY - from) / (threshold * 0.45 || 1))).toFixed(3);
      const bar = document.querySelector('header');
      if (bar && bar.style.getPropertyValue('--bar-fade') !== fade) bar.style.setProperty('--bar-fade', fade);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [clearOnTop]);

  useEffect(() => {
    setOpen(false);
    setMenu(null);
    setNotifOpen(false);
  }, [pathname, activeSection]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        burgerRef.current?.focus();
      }
    };

    const mq = window.matchMedia('(min-width: 860px)');

    const onMq = () => {
      if (mq.matches) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onMq);
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    if (!menu) return undefined;
    const onDown = (e) => {
      if (!e.target.closest?.('[data-dropdown]')) setMenu(null);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      document.getElementById(`${menu}-trigger`)?.focus();
      setMenu(null);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const isActive = (id) => {
    if (id === 'home') return pathname === '/';
    if (id === 'about') return pathname === '/about' || pathname.startsWith('/about/');
    return pathname === `/${id}` || pathname.startsWith(`/${id}/`);
  };
  const close = () => setOpen(false);

  if (AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;

  return (
    <>
      <header className={styles.bar} data-surface={surface} data-open={open || undefined}>
        <div className={styles.row}>
          <div className={styles.start}>
            <Link href="/" className={styles.logo} aria-label={t('nav.logoLabel')} onClick={close}>
              <BikiaLogo />
            </Link>
            <span data-tour="nav-controls" className={styles.start}>
              <LanguageSwitch />
              <ThemeToggle />
            </span>
          </div>

          <nav className={styles.nav} aria-label={t('nav.main')}>
            <ul>
              {ITEMS.map((it) => (
                <li key={it.id}>
                  <Link href={it.href} data-tour={`nav-${it.id}`} className={styles.navLink} data-active={isActive(it.id) || undefined} aria-current={isActive(it.id) ? 'page' : undefined}>
                    <Icon name={it.icon} size={22} />
                    <span>{t(it.labelKey)}</span>
                    {unreadPages.has(it.id) && <span className={styles.navDot} aria-hidden="true" />}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.end}>
            <div className={styles.wideOnly}>
              <NotificationsMenu {...notificationsMenuProps} />
            </div>
            {isSupportOnly && authenticated && (
              <div className={styles.wideOnly} data-tour="nav-account">
                <Link href="/dashboard" className={styles.supportHeadset} aria-label={t('dash.title') || 'Dashboard'}>
                  <Icon name="headset" size={22} />
                </Link>
              </div>
            )}
            {!isSupportOnly && (
              <>
                <span className={styles.chatWrap}>
                  <FlairButton href="/dashboard/chats" className={styles.navChat} aria-label={t('chat.title')}>
                    <Icon name="chat" size={22} />
                  </FlairButton>
                  {chatUnread > 0 && <span className={styles.chatDot}>{chatUnread > 9 ? '9+' : chatUnread}</span>}
                </span>
                <SupportChatWidget />
                <div className={styles.wideOnly} data-tour="nav-account">
                  {authenticated ? (
                    <ProfileMenu open={menu === 'profile-menu'} onToggle={setMenu} activeHref={activeProfileHref} onNavigate={() => setMenu(null)} userName={resolvedUserName} role={resolvedRole} avatarUrl={resolvedAvatar} />
                  ) : (
                    <FlairButton href="/login" className={styles.navLogin}>
                      {t('nav.login') || 'Login'}
                    </FlairButton>
                  )}
                </div>
              </>
            )}
            <button ref={burgerRef} type="button" className={`${styles.bubble} ${styles.burger}`} aria-expanded={open} aria-controls="site-menu" aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')} onClick={() => setOpen((v) => !v)}>
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>

        <div id="site-menu" className={styles.sheet} data-open={open || undefined}>
          <nav aria-label={t('nav.main')}>
            <ul>
              {ITEMS.map((it) => (
                <li key={it.id}>
                  <Link href={it.href} className={styles.sheetLink} data-active={isActive(it.id) || undefined} aria-current={isActive(it.id) ? 'page' : undefined} onClick={close}>
                    <span className={styles.sheetIcon}>
                      <Icon name={it.icon} />
                    </span>
                    {t(it.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {!isSupportOnly && (
          <div className={styles.sheetAccount}>
            <button
              type="button"
              className={styles.sheetLink}
              aria-label={notifications.unreadCount
                ? `${t('nav.notifications')}: ${notifications.unreadCount} ${t('ntf.unread')}`
                : t('nav.notifications')}
              aria-expanded={notifOpen}
              aria-controls="sheet-notifications"
              onClick={() => setNotifOpen((v) => !v)}
            >
              <span className={styles.sheetIcon}>
                <Icon name="bell" />
                {notifications.unreadCount > 0 && (
                  <span className={styles.notificationBellDot} aria-hidden="true" />
                )}
              </span>
              {t('nav.notifications')}
              {notifications.unreadCount > 0 && (
                <span className={styles.sheetNotifCount}>{notifications.unreadCount > 9 ? '9+' : notifications.unreadCount}</span>
              )}
              <Icon name="chevron" size={18} className={styles.sheetChevron} />
            </button>
            <div id="sheet-notifications" className={styles.sheetNotif} data-open={notifOpen || undefined}>
              <NotificationsBody
                items={notifItems}
                onSelect={selectNotification}
                onMarkAll={markAllNotifications}
                markAllPending={notifications.isPending?.('read-all')}
                unreadCount={notifications.unreadCount}
              />
            </div>
            {authenticated ? (
              <>
                {(resolvedUserName || resolvedRole) && (
                  <div className={styles.sheetProfileHead}>
                    <b className={styles.headName}>{resolvedUserName}</b>
                    {resolvedRole && (
                      <span className={styles.headRole}>
                        <RoleBadge t={t} role={resolvedRole} />
                      </span>
                    )}
                  </div>
                )}
                {PROFILE_ITEMS.map((it) => (
                  <ProfileRow key={it.id} item={it} active={it.href === activeProfileHref} onNavigate={close} className={styles.sheetLink} iconClass={styles.sheetIcon} />
                ))}
                <form action="/api/auth/logout" method="post" className={styles.formReset} onSubmit={submitLogout}>
                  <button type="submit" className={styles.ghostPill}>
                    <Icon name="logout" size={18} className={styles.flip} />
                    {t('nav.signOut')}
                  </button>
                </form>
              </>
            ) : (
              <Link href="/login" className={styles.sheetLink} onClick={close}>
                <span className={styles.sheetIcon}>
                  <Icon name="user" />
                </span>
                {t('nav.profile')}
              </Link>
            )}
          </div>
          )}

          {isSupportOnly && (
            <div className={styles.sheetAccount}>
              <button
                type="button"
                className={styles.sheetLink}
                aria-label={notifications.unreadCount
                  ? `${t('nav.notifications')}: ${notifications.unreadCount} ${t('ntf.unread')}`
                  : t('nav.notifications')}
                aria-expanded={notifOpen}
                aria-controls="sheet-notifications"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <span className={styles.sheetIcon}>
                  <Icon name="bell" />
                  {notifications.unreadCount > 0 && (
                    <span className={styles.notificationBellDot} aria-hidden="true" />
                  )}
                </span>
                {t('nav.notifications')}
                {notifications.unreadCount > 0 && (
                  <span className={styles.sheetNotifCount}>{notifications.unreadCount > 9 ? '9+' : notifications.unreadCount}</span>
                )}
                <Icon name="chevron" size={18} className={styles.sheetChevron} />
              </button>
              <div id="sheet-notifications" className={styles.sheetNotif} data-open={notifOpen || undefined}>
                <NotificationsBody
                  items={notifItems}
                  onSelect={selectNotification}
                  onMarkAll={markAllNotifications}
                  markAllPending={notifications.isPending?.('read-all')}
                  unreadCount={notifications.unreadCount}
                />
              </div>
              <form action="/api/auth/logout" method="post" className={styles.formReset} onSubmit={submitLogout}>
                <button type="submit" className={styles.ghostPill}>
                  <Icon name="logout" size={18} className={styles.flip} />
                  {t('nav.signOut')}
                </button>
              </form>
            </div>
          )}
        </div>
      </header>
      <div className={styles.scrim} data-open={open || undefined} onClick={close} aria-hidden />
    </>
  );
}
