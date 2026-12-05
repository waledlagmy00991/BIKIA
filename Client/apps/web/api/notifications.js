import { del, get, patch } from './client.js';

const PAGE_LIMIT = 20;

function notificationsPath(isAdmin) {
  return isAdmin ? '/admin/notifications' : '/notifications';
}

function requireNotificationPage(result) {
  const data = result?.data;
  if (
    result?.success !== true ||
    !Array.isArray(data?.items) ||
    !Number.isInteger(data?.unreadCount) ||
    data.unreadCount < 0 ||
    !Number.isInteger(data?.page) ||
    !Number.isInteger(data?.limit) ||
    !Number.isInteger(data?.total) ||
    data.total < 0
  ) {
    throw new Error('The notification service returned an invalid response.');
  }
  return data;
}

export async function getNotifications({ lang, signal, page = 1, isAdmin = false }) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_LIMIT),
    lang,
  });
  return requireNotificationPage(await get(`${notificationsPath(isAdmin)}?${params.toString()}`, { signal }));
}

export async function markNotificationRead(notificationId, { signal, isAdmin = false } = {}) {
  return patch(`${notificationsPath(isAdmin)}/${encodeURIComponent(notificationId)}/read`, undefined, { signal });
}

export async function markAllNotificationsRead({ signal, isAdmin = false } = {}) {
  return patch(`${notificationsPath(isAdmin)}/read-all`, undefined, { signal });
}

export async function deleteNotification(notificationId, { signal, isAdmin = false } = {}) {
  return del(`${notificationsPath(isAdmin)}/${encodeURIComponent(notificationId)}`, { signal });
}
