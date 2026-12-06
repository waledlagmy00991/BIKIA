const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getNotificationHref(notification) {
  if (!UUID_PATTERN.test(String(notification?.resourceId ?? ''))) return null;
  const resourceType = String(notification?.resourceType ?? '').toLowerCase();
  const type = String(notification?.type ?? '').toLowerCase();
  const id = notification.resourceId;
  if (resourceType === 'auction') return `/auctions/${id}`;
  if (resourceType === 'listing') return `/listings/${id}`;
  if (resourceType === 'company') return `/companies/${id}`;
  if (resourceType === 'supportticket') return `/dashboard/support/${id}`;
  if (resourceType === 'order' && type === 'chat_message_received') return `/dashboard/chats/${id}`;
  if (['order', 'orderdispute', 'purchaserequest', 'inspectionrequest'].includes(resourceType)) {
    return '/dashboard?section=orders';
  }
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
