const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSupportNotification(notification) {
  const type = String(notification?.type ?? '').toUpperCase();
  const resourceType = String(notification?.resourceType ?? '').toLowerCase();
  return type.startsWith('SUPPORT') || ['supportticket', 'supportreport'].includes(resourceType);
}

const ORDER_SECTIONS = ['order', 'orderdispute', 'purchaserequest', 'inspectionrequest', 'dispute'];
const WALLET_TYPES = ['auctiondeposit', 'coinpurchase', 'wallettransaction', 'wallet'];
const AUCTION_ORDER_TYPES = /payment|won|winner|offer|forfeit/;

export function getNotificationHref(notification) {
  if (isSupportNotification(notification)) return null;
  const resourceType = String(notification?.resourceType ?? '').toLowerCase();
  const type = String(notification?.type ?? '').toLowerCase();
  const rawId = String(notification?.resourceId ?? '');
  const id = UUID_PATTERN.test(rawId) ? rawId : '';

  if (resourceType === 'auction' && AUCTION_ORDER_TYPES.test(type)) {
    return `/dashboard?section=orders${rawId ? `&order=${encodeURIComponent(rawId)}` : ''}`;
  }
  if (resourceType === 'auction') return id ? `/auctions/${id}` : null;
  if (resourceType === 'listing') return id ? `/listings/${id}` : null;
  if (resourceType === 'company') return id ? `/companies/${id}` : null;
  if (resourceType === 'order' && type === 'chat_message_received') {
    return id ? `/dashboard/chats/${id}` : '/dashboard?section=messages';
  }
  if (ORDER_SECTIONS.includes(resourceType)) {
    return `/dashboard?section=orders${rawId ? `&order=${encodeURIComponent(rawId)}` : ''}`;
  }
  if (WALLET_TYPES.includes(resourceType)) return '/dashboard?section=wallet';
  if (type === 'interest_approved' || type === 'interest_rejected') return '/dashboard?section=profile';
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
