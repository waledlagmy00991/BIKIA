'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useUserNotificationsState } from '@/components/providers/UserNotificationsProvider';
import { ConfirmDialog, Modal } from '../../../Dashboard/components/shared/sections/Orders/components/Feedback';
import { formatNotificationDate, getNotificationHref, isSupportNotification } from '../navbar/notification-view';
import { ListSkeleton } from '@/components/shared/Skeletons';
import styles from './NotificationsSection.module.css';

const FILTERS = ['all', 'unread', 'read'];

export default function NotificationsSection() {
  const { t, lang, dir } = usePreferences();
  const notifications = useUserNotificationsState();
  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const [detail, setDetail] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const visibleItems = useMemo(
    () => notifications.items.filter((item) => {
      if (filter === 'unread') return !item.readAt;
      if (filter === 'read') return Boolean(item.readAt);
      return true;
    }),
    [filter, notifications.items],
  );
  const closeDetail = useCallback(() => setDetail(null), []);
  const closeDelete = useCallback(() => setDeleteCandidate(null), []);
  const readCount = Math.max(0, notifications.total - notifications.unreadCount);

  const openNotification = (notification) => {
    if (isSupportNotification(notification)) {
      if (!notification.readAt) void notifications.markRead(notification.id);
      window.dispatchEvent(new CustomEvent('bikia:open-support-chat'));
      return;
    }
    const href = getNotificationHref(notification);
    if (!href) {
      setDetail(notification);
      return;
    }
    if (!notification.readAt) void notifications.markRead(notification.id);
    router.push(href);
  };

  const counts = {
    all: notifications.total,
    unread: notifications.unreadCount,
    read: readCount,
  };

  return (
    <section className={styles.root} dir={dir} aria-labelledby="dashboard-notifications-title">
      <header className={styles.header}>
        <div>
          <h1 id="dashboard-notifications-title">{t('ntf.title')}</h1>
          <p>{t('ntf.subtitle')}</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.unreadCount}>
            {notifications.unreadCount} {t('ntf.unreadCountLabel')}
          </span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void notifications.markAllRead()}
            disabled={!notifications.unreadCount || notifications.isPending('read-all')}
          >
            {t('ntf.markAll')}
          </button>
        </div>
      </header>

      <div className={styles.filters} role="tablist" aria-label={t('ntf.title')}>
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={filter === value ? styles.filterActive : styles.filter}
            onClick={() => setFilter(value)}
          >
            {t(`ntf.${value}`)} <span>{counts[value]}</span>
          </button>
        ))}
      </div>

      {notifications.actionError && (
        <div className={styles.error} role="alert">
          <span>{t('ntf.actionError')}</span>
        </div>
      )}
      {notifications.error && notifications.items.length > 0 && (
        <div className={styles.error} role="alert">
          <span>{t('ntf.error')}</span>
          <button type="button" onClick={() => void notifications.refresh()}>
            {t('ntf.retry')}
          </button>
        </div>
      )}

      {notifications.status === 'loading' && notifications.items.length === 0 ? (
        <ListSkeleton rows={8} />
      ) : notifications.status === 'error' && notifications.items.length === 0 ? (
        <div className={styles.state} role="alert">
          <p>{t('ntf.errorDesc')}</p>
          <button type="button" className={styles.secondaryButton} onClick={() => void notifications.refresh()}>
            {t('ntf.retry')}
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className={styles.state}>
          <strong>{t('ntf.emptyTitle')}</strong>
          <p>{t('ntf.emptyDesc')}</p>
        </div>
      ) : (
        <ul key={`${filter}-${notifications.page}`} className={styles.list}>
          {visibleItems.map((notification) => {
            const unread = !notification.readAt;
            const title = notification.localizedTitle || t('ntf.typeGeneric');
            const message = notification.localizedMessage ?? notification.message;
            const date = formatNotificationDate(notification.createdAt, lang);
            return (
              <li key={notification.id} className={styles.item} data-unread={unread || undefined}>
                <button
                  type="button"
                  className={styles.itemMain}
                  onClick={() => openNotification(notification)}
                >
                  <span className={styles.itemText}>
                    <strong>{title}</strong>
                    {message && <span>{message}</span>}
                    {date && <time dateTime={notification.createdAt}>{date}</time>}
                  </span>
                  {unread && <span className={styles.newBadge}>{t('ntf.newBadge')}</span>}
                </button>
                <div className={styles.itemActions}>
                  {unread && (
                    <button
                      type="button"
                      className={styles.actionButton}
                      disabled={notifications.isPending(`read:${notification.id}`)}
                      onClick={() => void notifications.markRead(notification.id)}
                    >
                      {t('ntf.markRead')}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${styles.actionButton} ${styles.deleteButton}`}
                    disabled={notifications.isPending(`delete:${notification.id}`)}
                    onClick={() => setDeleteCandidate(notification)}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                      <path d="M3.5 5.5h13M8 5.5V3.8h4v1.7m-6.7 0 .8 10.1c.1.8.7 1.4 1.5 1.4h4.8c.8 0 1.4-.6 1.5-1.4l.8-10.1M8.2 8.5v5.8m3.6-5.8v5.8" />
                    </svg>
                    {t('ntf.delete')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {notifications.hasMore && (
        <div className={styles.loadMoreWrap}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={notifications.status === 'loading-more'}
            onClick={() => void notifications.loadMore()}
          >
            {notifications.status === 'loading-more' ? t('ntf.loading') : t('ntf.loadMore')}
          </button>
        </div>
      )}

      {detail && (
        <Modal title={t('ntf.detailsTitle')} onClose={closeDetail} closeLabel={t('ntf.close')}>
          <h2 className={styles.detailTitle}>{detail.localizedTitle || t('ntf.typeGeneric')}</h2>
          <p className={styles.detailMessage}>{detail.localizedMessage ?? detail.message}</p>
          <time dateTime={detail.createdAt}>{formatNotificationDate(detail.createdAt, lang)}</time>
        </Modal>
      )}
      {deleteCandidate && (
        <ConfirmDialog
          title={lang === 'ar' ? 'هل أنت متأكد أنك تريد حذف هذا الإشعار؟' : 'Are you sure you want to delete this notification?'}
          text=""
          confirmLabel={t('ntf.delete')}
          cancelLabel={lang === 'ar' ? 'إلغاء' : 'Cancel'}
          danger
          confirmDisabled={notifications.isPending(`delete:${deleteCandidate.id}`)}
          onCancel={closeDelete}
          onConfirm={() => {
            const notificationId = deleteCandidate.id;
            closeDelete();
            void notifications.remove(notificationId);
          }}
        >
          <span className={styles.deleteConfirmIcon} aria-hidden="true">
            <svg viewBox="0 0 20 20" focusable="false">
              <path d="M3.5 5.5h13M8 5.5V3.8h4v1.7m-6.7 0 .8 10.1c.1.8.7 1.4 1.5 1.4h4.8c.8 0 1.4-.6 1.5-1.4l.8-10.1M8.2 8.5v5.8m3.6-5.8v5.8" />
            </svg>
          </span>
          <p className="so-text">
            {lang === 'ar'
              ? 'سيتم حذف هذا الإشعار من قائمتك.'
              : 'This notification will be removed from your list.'}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
