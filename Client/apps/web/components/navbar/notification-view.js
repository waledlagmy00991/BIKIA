const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getNotificationHref(notification) {
  if (!UUID_PATTERN.test(String(notification?.resourceId ?? ''))) return null;
  const resourceType = String(notification?.resourceType ?? '').toLowerCase();
  if (resourceType === 'auction') return `/auctions/${notification.resourceId}`;
  if (resourceType === 'listing') return `/listings/${notification.resourceId}`;
  if (resourceType === 'company') return `/companies/${notification.resourceId}`;
  return null;
}

export function formatNotificationDate(value, lang) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}
