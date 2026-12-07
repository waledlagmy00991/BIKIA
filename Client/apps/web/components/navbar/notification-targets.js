import { getNotificationHref } from './notification-view';

const ORDER_RESOURCE_TYPES = new Set(['order', 'orderdispute', 'purchaserequest', 'inspectionrequest', 'dispute']);

const AUCTION_PAYMENT_PATTERN = /PAYMENT|WON|WINNER|OFFER/;

export function getUnreadNotificationTargets(items = []) {
  const sections = new Set();
  const pages = new Set();
  const orderRefs = new Set();

  for (const notification of items) {
    if (notification?.readAt) continue;

    const href = getNotificationHref(notification);
    const section = href?.match(/[?&]section=([^&]+)/)?.[1];
    if (section) sections.add(section);
    const page = href?.match(/^\/(listings|auctions|companies)(?:\/|$)/)?.[1];
    if (page) pages.add(page);

    const resourceType = String(notification?.resourceType ?? '').toLowerCase();
    const type = String(notification?.type ?? '').toUpperCase();
    const resourceId = notification?.resourceId ? String(notification.resourceId) : '';
    const isOrderRelated =
      ORDER_RESOURCE_TYPES.has(resourceType) || (resourceType === 'auction' && AUCTION_PAYMENT_PATTERN.test(type));
    if (isOrderRelated) {
      sections.add('orders');
      if (resourceId) orderRefs.add(resourceId);
    }
    if (['auctiondeposit', 'coinpurchase'].includes(resourceType)) sections.add('wallet');
  }

  return { sections, pages, orderRefs };
}

const stripOrderPrefix = (value) => String(value ?? '').replace(/^(order|auction|purchase|request)-/i, '');

export function orderMatchesRef(order, ref) {
  if (!order || !ref) return false;
  const target = stripOrderPrefix(ref);
  const candidates = [order.id, order.sourceId, order.orderId, order.auctionId].filter(Boolean).map(String);
  return candidates.some((candidate) => candidate === String(ref) || stripOrderPrefix(candidate) === target);
}

export function orderHasUnreadNotification(order, orderRefs) {
  if (!order || !orderRefs?.size) return false;
  const candidates = [order.id, order.sourceId, order.orderId, order.auctionId].filter(Boolean).map(String);
  for (const candidate of candidates) {
    if (orderRefs.has(candidate)) return true;
    const stripped = candidate.replace(/^(order|auction|purchase|request)-/i, '');
    if (stripped !== candidate && orderRefs.has(stripped)) return true;
  }
  return false;
}
