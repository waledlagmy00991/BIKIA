import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications.js';
import { DIRS } from '../../../packages/i18n/config.js';
import { translate } from '../../../packages/i18n/dictionaries.js';
import { createNotificationState, notificationReducer } from '../components/navbar/notification-state.js';
import { formatNotificationDate, getNotificationHref } from '../components/navbar/notification-view.js';

const USER_A = 'user-a';
const USER_B = 'user-b';
const NOTIFICATION_ID = '00000000-0000-4000-8000-000000000101';
const AUCTION_ID = '00000000-0000-4000-8000-000000000201';

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return payload;
    },
  };
}

function apply(state, type, values = {}) {
  return notificationReducer(state, { type, userId: state.userId, ...values });
}

test('notification API uses only authenticated-user routes and preserves response data', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (options.method === 'GET') {
      return response({
        success: true,
        data: { items: [], page: 1, limit: 20, total: 0, unreadCount: 0 },
      });
    }
    return response({ success: true, data: { id: NOTIFICATION_ID } });
  };

  try {
    const page = await getNotifications({ lang: 'ar', page: 2 });
    assert.deepEqual(page.items, []);
    assert.equal(page.unreadCount, 0);
    await markNotificationRead(NOTIFICATION_ID);
    await markAllNotificationsRead();
    await deleteNotification(NOTIFICATION_ID);

    assert.match(calls[0].url, /\/api\/notifications\?page=2&limit=20&lang=ar$/);
    assert.deepEqual(
      calls.map(({ options }) => options.method),
      ['GET', 'PATCH', 'PATCH', 'DELETE'],
    );
    assert.ok(calls.every(({ url }) => url.includes('/api/notifications') && !url.includes('/admin/')));
    assert.match(calls[1].url, new RegExp(`/notifications/${NOTIFICATION_ID}/read$`));
    assert.match(calls[2].url, /\/notifications\/read-all$/);
    assert.match(calls[3].url, new RegExp(`/notifications/${NOTIFICATION_ID}$`));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('notification API failure is surfaced so the panel can retry', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1
      ? response({ success: false, message: 'Temporary failure' }, 503)
      : response({
          success: true,
          data: { items: [], page: 1, limit: 20, total: 0, unreadCount: 0 },
        });
  };

  try {
    await assert.rejects(getNotifications({ lang: 'en' }), /Temporary failure/);
    const retried = await getNotifications({ lang: 'en' });
    assert.equal(calls, 2);
    assert.deepEqual(retried.items, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('notification state covers loading, empty, failure, retry, and unread count', () => {
  let state = createNotificationState();
  assert.equal(state.status, 'idle');
  state = notificationReducer(state, {
    type: 'identity-changed',
    userId: USER_A,
  });
  assert.equal(state.status, 'loading');
  state = apply(state, 'load-start', { requestId: 1 });
  state = apply(state, 'load-success', {
    requestId: 1,
    items: [],
    unreadCount: 0,
    total: 0,
    page: 1,
    limit: 20,
  });
  assert.equal(state.status, 'ready');
  assert.equal(state.items.length, 0);

  state = apply(state, 'load-start', { requestId: 2 });
  state = apply(state, 'load-error', { requestId: 2, message: 'offline' });
  assert.equal(state.status, 'error');
  assert.equal(state.error, 'offline');

  state = apply(state, 'load-start', { requestId: 3 });
  state = apply(state, 'load-success', {
    requestId: 3,
    items: [{ id: NOTIFICATION_ID, readAt: null }],
    unreadCount: 4,
    total: 10,
    page: 1,
    limit: 20,
  });
  assert.equal(state.status, 'ready');
  assert.equal(state.unreadCount, 4);
});

test('mark one, mark all, and delete keep unread count consistent', () => {
  let state = createNotificationState(USER_A);
  state = apply(state, 'load-start', { requestId: 1 });
  state = apply(state, 'load-success', {
    requestId: 1,
    items: [
      { id: NOTIFICATION_ID, readAt: null },
      { id: 'read-notification', readAt: '2026-12-01T00:00:00.000Z' },
      { id: 'second-unread', readAt: null },
      { id: 'third-unread', readAt: null },
    ],
    unreadCount: 3,
    total: 4,
    page: 1,
    limit: 20,
  });

  state = apply(state, 'action-start', { key: `read:${NOTIFICATION_ID}` });
  state = apply(state, 'mark-read', {
    notificationId: NOTIFICATION_ID,
    readAt: '2026-12-01T01:00:00.000Z',
  });
  assert.equal(state.unreadCount, 2);
  assert.ok(state.items[0].readAt);

  state = apply(state, 'action-start', { key: 'delete:second-unread' });
  state = apply(state, 'delete', { notificationId: 'second-unread' });
  assert.equal(state.unreadCount, 1);
  assert.equal(
    state.items.some(({ id }) => id === 'second-unread'),
    false,
  );

  state = apply(state, 'action-start', { key: 'read-all' });
  state = apply(state, 'mark-all-read', { readAt: '2026-12-01T02:00:00.000Z' });
  assert.equal(state.unreadCount, 0);
  assert.ok(state.items.every(({ readAt }) => readAt));

  state = apply(state, 'delete', { notificationId: 'read-notification' });
  assert.equal(
    state.items.some(({ id }) => id === 'read-notification'),
    false,
  );
  assert.equal(state.unreadCount, 0);

  state = apply(state, 'delete', { notificationId: 'third-unread' });
  assert.equal(
    state.items.some(({ id }) => id === 'third-unread'),
    false,
  );
  assert.equal(state.unreadCount, 0);
  assert.equal(state.total, 1);
});

test('notification mutations invalidate an in-flight stale list response', () => {
  let state = createNotificationState(USER_A);
  state = apply(state, 'load-start', { requestId: 1 });
  state = apply(state, 'load-success', {
    requestId: 1,
    items: [{ id: NOTIFICATION_ID, readAt: null }],
    unreadCount: 1,
    total: 1,
    page: 1,
    limit: 20,
  });
  state = apply(state, 'load-start', { requestId: 2 });
  state = apply(state, 'load-invalidated', { requestId: 3 });
  state = apply(state, 'mark-read', {
    notificationId: NOTIFICATION_ID,
    readAt: '2026-12-01T01:00:00.000Z',
  });

  state = apply(state, 'load-success', {
    requestId: 2,
    items: [{ id: NOTIFICATION_ID, readAt: null }],
    unreadCount: 1,
    total: 1,
    page: 1,
    limit: 20,
  });
  assert.ok(state.items[0].readAt);
  assert.equal(state.unreadCount, 0);
  assert.equal(state.status, 'ready');
});

test('notification pagination appends later pages without duplicate rows', () => {
  let state = createNotificationState(USER_A);
  state = apply(state, 'load-start', { requestId: 1 });
  state = apply(state, 'load-success', {
    requestId: 1,
    items: [{ id: NOTIFICATION_ID, readAt: null }],
    unreadCount: 2,
    total: 2,
    page: 1,
    limit: 1,
  });
  state = apply(state, 'load-start', { requestId: 2, append: true });
  state = apply(state, 'load-success', {
    requestId: 2,
    append: true,
    items: [
      { id: NOTIFICATION_ID, readAt: null },
      { id: 'later-page-notification', readAt: null },
    ],
    unreadCount: 2,
    total: 2,
    page: 2,
    limit: 1,
  });
  assert.equal(state.items.length, 2);
  assert.equal(state.page, 2);
  assert.equal(state.total, 2);
});

test('logout and account switching clear notifications and ignore stale responses', () => {
  let state = createNotificationState();
  state = notificationReducer(state, {
    type: 'identity-changed',
    userId: USER_A,
  });
  state = apply(state, 'load-start', { requestId: 1 });
  state = notificationReducer(state, {
    type: 'identity-changed',
    userId: USER_B,
  });

  const switched = notificationReducer(state, {
    type: 'load-success',
    userId: USER_A,
    requestId: 1,
    items: [{ id: NOTIFICATION_ID, readAt: null }],
    unreadCount: 1,
  });
  assert.equal(switched.userId, USER_B);
  assert.deepEqual(switched.items, []);
  assert.equal(switched.unreadCount, 0);

  state = notificationReducer(switched, {
    type: 'identity-changed',
    userId: null,
  });
  assert.equal(state.status, 'idle');
  assert.deepEqual(state.items, []);
});

test('notification translations and navigation respect locale and valid resources', () => {
  assert.equal(translate('en', 'ntf.retry'), 'Retry');
  assert.equal(translate('ar', 'ntf.retry'), 'إعادة المحاولة');
  assert.equal(translate('en', 'ntf.viewAll'), 'View all notifications');
  assert.equal(translate('ar', 'ntf.viewAll'), 'عرض كل الإشعارات');
  assert.equal(translate('en', 'ntf.unreadCountLabel'), 'unread');
  assert.equal(translate('ar', 'ntf.unreadCountLabel'), 'غير مقروء');
  assert.equal(DIRS.en, 'ltr');
  assert.equal(DIRS.ar, 'rtl');
  assert.ok(formatNotificationDate('2026-12-04T12:00:00.000Z', 'ar'));
  assert.equal(getNotificationHref({ resourceType: 'Auction', resourceId: AUCTION_ID }), `/auctions/${AUCTION_ID}`);
  assert.equal(getNotificationHref({ resourceType: 'Listing', resourceId: AUCTION_ID }), `/listings/${AUCTION_ID}`);
  assert.equal(getNotificationHref({ resourceType: 'Company', resourceId: AUCTION_ID }), `/companies/${AUCTION_ID}`);
  assert.equal(getNotificationHref({ resourceType: 'User', resourceId: AUCTION_ID }), null);
  assert.equal(getNotificationHref({ resourceType: 'Auction', resourceId: 'not-an-id' }), null);
});
