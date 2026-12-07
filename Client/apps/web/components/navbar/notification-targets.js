import { getNotificationHref } from './notification-view';

const ORDER_RESOURCE_TYPES = new Set(['order', 'orderdispute', 'purchaserequest', 'inspectionrequest', 'dispute']);

const AUCTION_PAYMENT_PATTERN = /PAYMENT|WON|WINNER|OFFER/;
const PROFILE_TYPE_PATTERN = /VERIF|PROFILE|ACCOUNT|PASSWORD|EMAIL/;
const PAGE_TO_SECTION = { listings: 'listings', auctions: 'auctions' };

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
    if (page) {
      pages.add(page);
      const mapped = PAGE_TO_SECTION[page];
      if (mapped) sections.add(mapped);
    }

    const resourceType = String(notification?.resourceType ?? '').toLowerCase();
    const type = String(notification?.type ?? '').toUpperCase();
    const resourceId = notification?.resourceId ? String(notification.resourceId) : '';
    const isOrderRelated =
      ORDER_RESOURCE_TYPES.has(resourceType) || (resourceType === 'auction' && AUCTION_PAYMENT_PATTERN.test(type));
    if (isOrderRelated) {
      sections.add('orders');
      if (resourceId) orderRefs.add(resourceId);
    }
    if (resourceType === 'order' && type === 'CHAT_MESSAGE_RECEIVED') sections.add('messages');
    if (resourceType === 'user' || PROFILE_TYPE_PATTERN.test(type)) sections.add('profile');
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

function sameResource(a, b) {
  if (!a || !b) return false;
  const sa = String(a);
  const sb = String(b);
  return sa === sb || stripOrderPrefix(sa) === stripOrderPrefix(sb);
}

function notificationMatchesLocation(notification, pathname, params) {
  const href = getNotificationHref(notification);
  if (!href) return false;

  if (pathname.startsWith('/dashboard/chats/')) {
    const chatId = decodeURIComponent(pathname.split('/').pop() ?? '');
    const match = href.match(/^\/dashboard\/chats\/([^/?]+)/);
    return Boolean(match && decodeURIComponent(match[1]) === chatId);
  }

  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const section = href.match(/[?&]section=([^&]+)/)?.[1];
    const orderParam = href.match(/[?&]order=([^&]+)/)?.[1];
    const currentSection = params.get('section');
    const currentOrder = params.get('order');
    if (!currentSection || section !== currentSection) return false;
    if (currentOrder) {
      return Boolean(orderParam && sameResource(decodeURIComponent(orderParam), notification?.resourceId));
    }
    return true;
  }

  const pageMatch = href.match(/^\/(listings|auctions|companies)(?:\/([^/?]+))?/);
  if (!pageMatch) return false;
  const [, page, pageId] = pageMatch;
  if (pathname === `/${page}`) return true;
  return Boolean(pageId && pathname === `/${page}/${decodeURIComponent(pageId)}`);
}

export function getNotificationIdsForLocation(items = [], pathname = '', search = '') {
  const params = new URLSearchParams(search);
  const ids = [];
  for (const notification of items) {
    if (!notification?.id || notification.readAt) continue;
    if (notificationMatchesLocation(notification, pathname, params)) ids.push(notification.id);
  }
  return ids;
}
