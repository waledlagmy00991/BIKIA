export function createNotificationState(userId = null) {
  return {
    userId,
    status: userId ? 'loading' : 'idle',
    items: [],
    unreadCount: 0,
    total: 0,
    page: 0,
    limit: 20,
    error: null,
    actionError: null,
    requestId: 0,
    pendingKeys: [],
  };
}

function sameNotificationList(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (!x || !y || x.id !== y.id || x.readAt !== y.readAt) return false;
    if ((x.localizedTitle ?? '') !== (y.localizedTitle ?? '')) return false;
    if ((x.localizedMessage ?? x.message ?? '') !== (y.localizedMessage ?? y.message ?? '')) return false;
  }
  return true;
}

function withoutPendingKey(state, key) {
  return state.pendingKeys.includes(key)
    ? {
        ...state,
        pendingKeys: state.pendingKeys.filter((item) => item !== key),
      }
    : state;
}

export function notificationReducer(state, action) {
  if (action.type === 'identity-changed') {
    return action.userId === state.userId ? state : createNotificationState(action.userId);
  }

  if (action.userId !== state.userId) return state;

  switch (action.type) {
    case 'load-start':
      return {
        ...state,
        status: action.append ? 'loading-more' : state.items.length ? 'refreshing' : 'loading',
        error: null,
        requestId: action.requestId,
      };
    case 'load-success':
      if (!action.silent && action.requestId !== state.requestId) return state;
      if (
        !action.append &&
        state.status === 'ready' &&
        sameNotificationList(state.items, action.items) &&
        state.unreadCount === action.unreadCount &&
        state.total === action.total &&
        state.page === action.page &&
        state.limit === action.limit
      ) {
        return state;
      }
      return {
        ...state,
        status: 'ready',
        items: action.append
          ? [...state.items, ...action.items.filter((item) => !state.items.some((existing) => existing.id === item.id))]
          : action.items,
        unreadCount: action.unreadCount,
        total: action.total,
        page: action.page,
        limit: action.limit,
        error: null,
      };
    case 'load-error':
      if (action.requestId !== state.requestId) return state;
      return {
        ...state,
        status: state.items.length ? 'ready' : 'error',
        error: action.message,
      };
    case 'load-invalidated':
      return {
        ...state,
        status: state.items.length ? 'ready' : 'idle',
        error: null,
        requestId: action.requestId,
      };
    case 'action-start':
      return {
        ...state,
        actionError: null,
        pendingKeys: state.pendingKeys.includes(action.key) ? state.pendingKeys : [...state.pendingKeys, action.key],
      };
    case 'action-error':
      return {
        ...withoutPendingKey(state, action.key),
        actionError: action.message,
      };
    case 'mark-read': {
      const item = state.items.find((entry) => entry.id === action.notificationId);
      const next = withoutPendingKey(state, `read:${action.notificationId}`);
      if (!item || item.readAt) return next;
      return {
        ...next,
        items: state.items.map((entry) =>
          entry.id === action.notificationId ? { ...entry, readAt: action.readAt } : entry,
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
      };
    }
    case 'mark-all-read': {
      const next = withoutPendingKey(state, 'read-all');
      return {
        ...next,
        items: state.items.map((entry) => (entry.readAt ? entry : { ...entry, readAt: action.readAt })),
        unreadCount: 0,
      };
    }
    case 'delete': {
      const item = state.items.find((entry) => entry.id === action.notificationId);
      const next = withoutPendingKey(state, `delete:${action.notificationId}`);
      return {
        ...next,
        items: state.items.filter((entry) => entry.id !== action.notificationId),
        total: Math.max(0, state.total - (item ? 1 : 0)),
        unreadCount: item && !item.readAt ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
      };
    }
    case 'clear-action-error':
      return { ...state, actionError: null };
    default:
      return state;
  }
}
