'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { notify, liveTypeFor } from '@/components/shared/LiveNotifications/notify';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useUserNotificationsState } from './UserNotificationsProvider';
import { getNotificationHref, isSupportNotification } from '@/components/navbar/notification-view';
import { getNotificationIdsForLocation } from '@/components/navbar/notification-targets';
import { getSessionUser } from '@/lib/auth/client';

const SUPPORT_STAFF_ROLES = new Set(['SUPPORT', 'SUPPORT_TEAM', 'SITE_ADMIN', 'ADMIN_WEBSITE', 'PLATFORM_ADMIN']);

function isSupportStaff() {
  const me = getSessionUser();
  const roles = Array.isArray(me?.roles) ? me.roles : me?.role ? [me.role] : [];
  return roles.some((role) => SUPPORT_STAFF_ROLES.has(String(role).toUpperCase()));
}

const MAX_TOASTS_PER_REFRESH = 3;

export default function NotificationToastBridge() {
  const notifications = useUserNotificationsState();
  const { items = [], status, userId, markRead } = notifications;
  const { t } = usePreferences();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const seenRef = useRef(null);
  const userRef = useRef(userId);

  useEffect(() => {
    if (userRef.current !== userId) {
      userRef.current = userId;
      seenRef.current = null;
    }
    if (status !== 'ready') return;
    if (seenRef.current === null) {
      seenRef.current = new Set(items.map((item) => item?.id).filter(Boolean));
      return;
    }

    const fresh = items.filter(
      (item) => item?.id && !item.readAt && !seenRef.current.has(item.id),
    );
    for (const item of fresh) seenRef.current.add(item.id);

    for (const item of fresh.slice(0, MAX_TOASTS_PER_REFRESH)) {
      const text = item.localizedMessage ?? item.message ?? '';
      if (!text) continue;
      const support = isSupportNotification(item);
      const href = support ? null : getNotificationHref(item);
      const supportHref = support && isSupportStaff()
        ? `/dashboard?section=messages${item.resourceId ? `&ticket=${encodeURIComponent(item.resourceId)}` : ''}`
        : null;
      const url = supportHref ?? href;
      notify({
        id: `ntf-${item.id}`,
        type: liveTypeFor(item),
        title: item.localizedTitle ?? '',
        message: text,
        action: {
          label: t('dash.common.viewDetails'),
          url: url ?? undefined,
          onClick: () => {
            if (support) {
              if (!supportHref) {
                window.dispatchEvent(new CustomEvent('bikia:open-support-chat'));
              }
            }
          },
        },
      });
    }
  }, [items, status, userId, router, t]);

  useEffect(() => {
    if (status !== 'ready' || typeof markRead !== 'function') return;
    const search = searchParams?.toString() ?? '';
    const ids = getNotificationIdsForLocation(items, pathname ?? '', search);
    for (const id of ids.slice(0, 10)) void markRead(id);
  }, [items, status, pathname, searchParams, markRead]);

  return null;
}
