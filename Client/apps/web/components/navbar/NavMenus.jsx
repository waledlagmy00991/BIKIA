'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { submitLogout } from '@/lib/auth/client';
import { PROFILE_EVENT, reloadProfileUpdate } from '@/lib/profile-update';
import { Icon } from './Icons';
import FlairButton from '@bikia/ui/FlairButton';
import RoleBadge, { roleText } from '../../../Dashboard/components/shared/RoleBadge/RoleBadge';
import styles from './Navbar.module.css';

export const PROFILE_ITEMS = [
  { id: 'dashboard', href: '/dashboard?section=home', labelKey: 'nav.dashboard', icon: 'dashboard' },
  { id: 'profile', href: '/dashboard?section=profile', labelKey: 'nav.myProfile', icon: 'user' },
  { id: 'settings', href: '/dashboard?section=settings', labelKey: 'nav.settings', icon: 'settings' },
];

function onPanelKeyDown(e) {
  const items = [...e.currentTarget.querySelectorAll('[role="menuitem"]')];
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  let next = null;
  if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
  else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
  else if (e.key === 'Home') next = items[0];
  else if (e.key === 'End') next = items[items.length - 1];
  if (next) {
    e.preventDefault();
    next.focus();
  }
}

function Menu({
  id,
  open,
  onToggle,
  label,
  icon,
  triggerClass,
  children,
  panelClass,
  tipEnd = true,
  extra,
  avatar = '',
  hasUnread = false,
}) {
  const wrap = useRef(null);
  const focusFirst = useRef(false);
  useEffect(() => {
    if (open && focusFirst.current) wrap.current?.querySelector('[role="menuitem"]')?.focus();
    focusFirst.current = false;
  }, [open]);
  return (
    <div className={styles.menuWrap} data-dropdown ref={wrap}>
      <FlairButton type="button" id={`${id}-trigger`} className={`${styles.bubble} ${triggerClass || ''}`} aria-haspopup="menu" aria-expanded={open} aria-controls={id} aria-label={label} data-open={open || undefined} data-notifications-unread={hasUnread || undefined} onClick={() => onToggle(open ? null : id)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); focusFirst.current = true; onToggle(id); } }}>
        {avatar ? <img className={styles.triggerAvatar} src={avatar} alt="" /> : <Icon name={icon} />}
        {extra}
        <span className={`${styles.tip} ${tipEnd ? styles.tipEnd : ''}`} aria-hidden>
          {label}
        </span>
      </FlairButton>
      <div id={id} role="menu" aria-labelledby={`${id}-trigger`} className={`${styles.panel} ${panelClass || ''}`} data-open={open || undefined} onKeyDown={onPanelKeyDown}>
        {children}
      </div>
    </div>
  );
}

const NOTIF_KIND = {
  chat: { icon: 'chat', color: '#1E86FF' },
  order: { icon: 'package', color: '#00C9A7' },
  shipping: { icon: 'truck', color: '#FFB800' },
  money: { icon: 'money', color: '#7C5CFF' },
  auction: { icon: 'auctions', color: '#FF3D71' },
  support: { icon: 'headset', color: '#00B8D9' },
  alert: { icon: 'alert', color: '#FF5533' },
  done: { icon: 'check', color: '#22A06B' },
};

function notifKind(notification) {
  const value = String(notification?.type ?? '').toUpperCase();
  const resourceType = String(notification?.resourceType ?? '').toLowerCase();
  if (value.includes('CHAT')) return 'chat';
  if (value.startsWith('INTEREST_REQUEST')) return 'support';
  if (notification?.support || value.includes('SUPPORT') || ['supportticket', 'supportreport'].includes(resourceType)) return 'support';
  if (value.includes('AUCTION')) return 'auction';
  if (value.includes('SHIPPING') || value.includes('DELIVERY')) return 'shipping';
  if (/PAYMENT|ESCROW|DEPOSIT|REFUND|FEE|TRANSFER|CREDIT|PURCHASE/.test(value)) return 'money';
  if (/COMPLETED|APPROVED|RELEASED|CONFIRMED/.test(value)) return 'done';
  if (/DISPUTE|REJECTED|CANCELLED|EXPIRED|FAILED|FORFEIT/.test(value)) return 'alert';
  if (/ORDER|LISTING|INSPECTION|PREVIEW|COMPANY/.test(value)) return 'order';
  return 'order';
}

export function NotificationsBody({ items = [], onSelect, onMarkAll, markAllPending = false, unreadCount = 0 }) {
  const { t } = usePreferences();
  const listRef = useRef(null);

  useEffect(() => {
    const root = listRef.current;
    if (!root) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      root.querySelectorAll('li').forEach((el) => el.classList.add(styles.notifIn));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add(styles.notifIn);
            observer.unobserve(entry.target);
          }
        });
      },
      { root, threshold: 0.05 },
    );
    root.querySelectorAll('li').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  return (
    <div className={styles.notificationsBody}>
      <div className={styles.notificationsHeader}>
        <div>
          <div className={styles.notificationsTitle}>
            <b>{t('ntf.title')}</b>
            <span className={styles.unreadCount} aria-label={`${unreadCount} ${t('ntf.unread')}`}>
              {unreadCount}
            </span>
          </div>
          <p>{t('ntf.subtitle')}</p>
        </div>
        {unreadCount > 0 && onMarkAll && (
          <button
            type="button"
            role="menuitem"
            className={styles.markAllRead}
            disabled={markAllPending}
            onClick={onMarkAll}
          >
            {t('ntf.markAll')}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <Icon name="bell" size={22} />
          </span>
          <b>{t('nav.notificationsEmpty')}</b>
          <p>{t('nav.notificationsEmptyText')}</p>
        </div>
      ) : (
        <div className={styles.notifScroll}>
        <ul ref={listRef} className={styles.notifList}>
          {items.map((n) => {
            const kindKey = notifKind(n);
            const kind = NOTIF_KIND[kindKey] ?? NOTIF_KIND.order;
            const srcLabel = t(`ntf.src.${kindKey}`);
            const inner = (
              <>
                <span className={styles.notifIcon} style={{ backgroundColor: kind.color }}>
                  <Icon name={kind.icon} size={20} />
                </span>
                <span className={styles.notifBody}>
                  <span className={styles.notifTitleRow}>
                    <span className={styles.notifSrc}>{srcLabel}</span>
                    <b>{n.title || srcLabel}</b>
                    {n.time && <time>{n.time}</time>}
                  </span>
                  {n.text && <span className={styles.notifText}>{n.text}</span>}
                </span>
              </>
            );
            const handleSupport = () => {
              onSelect?.(n);
              window.dispatchEvent(new CustomEvent('bikia:open-support-chat'));
            };
            return (
              <li key={n.id} data-unread={n.unread || undefined}>
                {n.support ? (
                  <button type="button" role="menuitem" className={styles.notifItem} onClick={handleSupport}>
                    {inner}
                  </button>
                ) : n.href ? (
                  <Link href={n.href} role="menuitem" className={styles.notifItem} onClick={() => onSelect?.(n)}>
                    <span className={styles.notificationIcon}><Icon name="bell" size={18} /></span>
                    {inner}
                    {n.unread && <span className={styles.notificationDot} aria-label={t('ntf.newBadge')} />}
                  </Link>
                ) : (
                  <button type="button" role="menuitem" className={styles.notifItem} onClick={() => onSelect?.(n)}>
                    <span className={styles.notificationIcon}><Icon name="bell" size={18} /></span>
                    {inner}
                    {n.unread && <span className={styles.notificationDot} aria-label={t('ntf.newBadge')} />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </div>
      )}
      <Link href="/dashboard?section=notifications" role="menuitem" className={styles.viewAllNotifications}>
        {t('ntf.viewAll')}
        <Icon name="chevron" size={16} />
      </Link>
    </div>
  );
}

export function NotificationsMenu({ open, onToggle, items = [], extra = null, onSelect, onMarkAll, markAllPending = false, unreadCount = 0 }) {
  const { t } = usePreferences();
  const label = unreadCount
    ? `${t('nav.notifications')}: ${unreadCount} ${t('ntf.unread')}`
    : t('nav.notifications');
  return (
    <Menu
      id="notifications-menu"
      open={open}
      onToggle={onToggle}
      label={label}
      icon="bell"
      triggerClass={styles.notificationTrigger}
      hasUnread={unreadCount > 0}
      panelClass={styles.panelWide}
      extra={extra}
    >
      <NotificationsBody
        items={items}
        onSelect={onSelect}
        onMarkAll={onMarkAll}
        markAllPending={markAllPending}
        unreadCount={unreadCount}
      />
    </Menu>
  );
}

export function ProfileRow({
  item,
  active,
  onNavigate,
  className = styles.menuItem,
  iconClass,
}) {
  const icon = iconClass ? (
    <span className={iconClass}>
      <Icon name={item.icon} />
    </span>
  ) : (
    <Icon name={item.icon} size={18} />
  );
  const { t } = usePreferences();
  const content = (
    <>
      {icon}
      <span>{t(item.labelKey)}</span>
    </>
  );
  return (
    <Link href={item.href} role="menuitem" className={className} aria-current={active ? 'page' : undefined} onClick={onNavigate}>
      {content}
    </Link>
  );
}

export function ProfileMenu({ open, onToggle, activeHref, onNavigate, userName = '', role = '', avatarUrl = '' }) {
  const { t } = usePreferences();
  const [profile, setProfile] = useState({});

  useEffect(() => {
    const sync = (event) => setProfile(event?.detail ?? reloadProfileUpdate());
    const syncStorage = () => setProfile(reloadProfileUpdate());
    setProfile(reloadProfileUpdate());
    window.addEventListener(PROFILE_EVENT, sync);
    window.addEventListener('bikia-auth-change', syncStorage);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener(PROFILE_EVENT, sync);
      window.removeEventListener('bikia-auth-change', syncStorage);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

  const avatar = avatarUrl || profile.avatar || '';
  const name = profile.name || userName;
  const effectiveRole = role || profile.role || '';
  const roleLabelText = effectiveRole ? roleText(t, effectiveRole, profile.role ?? '') : '';
  const triggerLabel = roleLabelText ? `${name || t('nav.profileMenu')} · ${roleLabelText}` : t('nav.profileMenu');

  return (
    <Menu id="profile-menu" open={open} onToggle={onToggle} label={triggerLabel} icon="user" triggerClass={styles.avatar} panelClass={styles.panelNarrow} avatar={avatar}>
      <div className={styles.panelHead}>
        <span className={styles.headAvatar}>
          {avatar ? <img className={styles.headAvatarImage} src={avatar} alt="" /> : <Icon name="user" size={20} />}
        </span>
        <div className={styles.headIdentity}>
          <b className={styles.headName}>{name}</b>
          {effectiveRole && (
            <span className={styles.headRole}>
              <RoleBadge t={t} role={effectiveRole} fallback={profile.role ?? ''} />
            </span>
          )}
        </div>
      </div>
      <div className={styles.menuList}>
        {PROFILE_ITEMS.map((item) => (
          <ProfileRow key={item.id} item={item} active={item.href === activeHref} onNavigate={onNavigate} />
        ))}
      </div>
      <div className={styles.divider} />
      <form action="/api/auth/logout" method="post" className={styles.formReset} onSubmit={submitLogout}>
        <button type="submit" role="menuitem" className={`${styles.menuItem} ${styles.menuDanger}`}>
          <Icon name="logout" size={18} className={styles.flip} />
          <span>{t('nav.signOut')}</span>
        </button>
      </form>
    </Menu>
  );
}
