'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { Icon } from './icons';
import styles from './Navbar.module.css';

/* start config */
/*
   UI-first stage: these menus are fully designed but only wired to what already exists.
   - A profile item WITH an `href` is a working link. An item WITHOUT one is shown disabled with a "Soon" tag; give it an
     href (or an onClick) when its page exists.
   - Notifications: pass real items to <NotificationsMenu items={...}>. Each item is { id, title, text?, time?, href?, unread? }.
     Until a notifications source exists the panel shows its honest empty state (no fake items, no unread count).
*/
export const PROFILE_ITEMS = [
  { id: 'dashboard', href: '/dashboard', labelKey: 'nav.dashboard', icon: 'dashboard' }, // works today
  { id: 'profile', labelKey: 'nav.myProfile', icon: 'user' }, // TODO: profile page
  { id: 'myListings', labelKey: 'nav.myListings', icon: 'listings' }, // TODO: user's listings page
  { id: 'settings', labelKey: 'nav.settings', icon: 'settings' }, // TODO: settings page
];
/* end config */

/* keyboard: arrows / Home / End move between the menu items of an open panel */
function onPanelKeyDown(e) {
  const items = [...e.currentTarget.querySelectorAll('[role="menuitem"]')];
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  let next = null;
  if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
  else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
  else if (e.key === 'Home') next = items[0];
  else if (e.key === 'End') next = items[items.length - 1];
  if (next) { e.preventDefault(); next.focus(); }
}

/** Shared trigger + panel wrapper. The parent (Navbar) owns which menu is open and handles outside-click / Escape. */
function Menu({ id, open, onToggle, label, icon, triggerClass, children, panelClass, tipEnd = true, extra }) {
  const wrap = useRef(null);
  const focusFirst = useRef(false);
  useEffect(() => {
    if (open && focusFirst.current) wrap.current?.querySelector('[role="menuitem"]')?.focus();
    focusFirst.current = false;
  }, [open]);
  return (
    <div className={styles.menuWrap} data-dropdown ref={wrap}>
      <button
        type="button"
        id={`${id}-trigger`}
        className={`${styles.bubble} ${triggerClass || ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        data-open={open || undefined}
        onClick={() => onToggle(open ? null : id)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); focusFirst.current = true; onToggle(id); } }}
      >
        <Icon name={icon} />
        {extra}
        <span className={`${styles.tip} ${tipEnd ? styles.tipEnd : ''}`} aria-hidden>{label}</span>
      </button>
      <div id={id} role="menu" aria-labelledby={`${id}-trigger`} className={`${styles.panel} ${panelClass || ''}`} data-open={open || undefined} onKeyDown={onPanelKeyDown}>
        {children}
      </div>
    </div>
  );
}

/** The body of the notifications panel (also reused inside the mobile sheet). */
export function NotificationsBody({ items = [] }) {
  const { t } = usePreferences();
  return (
    <>
      <div className={styles.panelHead}><b>{t('nav.notifications')}</b></div>
      {items.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}><Icon name="bell" size={22} /></span>
          <b>{t('nav.notificationsEmpty')}</b>
          <p>{t('nav.notificationsEmptyText')}</p>
        </div>
      ) : (
        <ul className={styles.notifList}>
          {items.map((n) => {
            const inner = (<><b>{n.title}</b>{n.text && <span>{n.text}</span>}{n.time && <small>{n.time}</small>}</>);
            return (
              <li key={n.id} data-unread={n.unread || undefined}>
                {n.href ? <Link href={n.href} role="menuitem" className={styles.notifItem}>{inner}</Link> : <div role="menuitem" tabIndex={-1} className={styles.notifItem}>{inner}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Bell button + dropdown. No unread badge is drawn until there is a real unread count to show. */
export function NotificationsMenu({ open, onToggle, items = [] }) {
  const { t } = usePreferences();
  return (
    <Menu id="notifications-menu" open={open} onToggle={onToggle} label={t('nav.notifications')} icon="bell" panelClass={styles.panelWide}>
      <NotificationsBody items={items} />
    </Menu>
  );
}

/** One row of the profile menu: a link when the destination exists, otherwise a disabled row tagged "Soon". */
export function ProfileRow({ item, active, onNavigate, className = styles.menuItem, tagClass = styles.soon, iconClass }) {
  const { t } = usePreferences();
  const icon = iconClass ? <span className={iconClass}><Icon name={item.icon} /></span> : <Icon name={item.icon} size={18} />;
  const content = (<>{icon}<span>{t(item.labelKey)}</span></>);
  if (item.href) {
    return (
      <Link href={item.href} role="menuitem" className={className} aria-current={active ? 'page' : undefined} onClick={onNavigate}>{content}</Link>
    );
  }
  return (
    <button type="button" role="menuitem" className={className} aria-disabled="true" onClick={(e) => e.preventDefault()}>
      {content}<em className={tagClass}>{t('nav.soon')}</em>
    </button>
  );
}

/** Avatar button + account dropdown (Dashboard, My Profile, My Listings, Settings, Logout). Logout uses the existing route. */
export function ProfileMenu({ open, onToggle, pathname, onNavigate }) {
  const { t } = usePreferences();
  return (
    <Menu id="profile-menu" open={open} onToggle={onToggle} label={t('nav.profileMenu')} icon="user" triggerClass={styles.avatar} panelClass={styles.panelNarrow}>
      <div className={styles.panelHead}>
        <span className={styles.headAvatar}><Icon name="user" size={20} /></span>
        <b>{t('nav.signedIn')}</b>
      </div>
      <div className={styles.menuList}>
        {PROFILE_ITEMS.map((it) => (
          <ProfileRow key={it.id} item={it} active={it.href && pathname.startsWith(it.href)} onNavigate={onNavigate} />
        ))}
      </div>
      <div className={styles.divider} />
      <form action="/api/auth/logout" method="post" className={styles.formReset}>
        <button type="submit" role="menuitem" className={`${styles.menuItem} ${styles.menuDanger}`}>
          <Icon name="logout" size={18} className={styles.flip} /><span>{t('nav.signOut')}</span>
        </button>
      </form>
    </Menu>
  );
}
