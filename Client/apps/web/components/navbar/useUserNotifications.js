'use client';

import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications';
import { getSessionUser } from '@/lib/auth/client';
import { createNotificationState, notificationReducer } from './notification-state';

function errorMessage(error) {
  return error instanceof Error ? error.message : 'Request failed.';
}

export function useUserNotifications(lang) {
  const [state, dispatch] = useReducer(notificationReducer, null, () => createNotificationState());
  const identityRef = useRef(null);
  const isAdminRef = useRef(false);
  const identityVersionRef = useRef(0);
  const requestIdRef = useRef(0);
  const languageRef = useRef(lang);
  const inFlightRef = useRef(null);
  const requestControllerRef = useRef(null);
  const mutationControllersRef = useRef(new Map());
  const pendingMutationsRef = useRef(new Set());
  const mountedRef = useRef(false);

  const load = useCallback((userId, { page = 1, append = false, silent = false } = {}) => {
    if (!userId || identityRef.current !== userId || !mountedRef.current) return Promise.resolve();
    if (inFlightRef.current?.userId === userId && inFlightRef.current?.page === page) {
      return inFlightRef.current.promise;
    }

    const requestId = ++requestIdRef.current;
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    if (!silent) dispatch({ type: 'load-start', userId, requestId, append });
    const isAdmin = isAdminRef.current;

    const promise = getNotifications({
      lang: languageRef.current,
      signal: controller.signal,
      page,
      isAdmin,
    })
      .then(({ items, unreadCount, total, page: resultPage, limit }) => {
        if (
          mountedRef.current &&
          identityRef.current === userId &&
          requestIdRef.current === requestId &&
          !controller.signal.aborted
        ) {
          dispatch({
            type: 'load-success',
            userId,
            requestId,
            items,
            unreadCount,
            total,
            page: resultPage,
            limit,
            append,
            silent,
          });
        }
      })
      .catch((error) => {
        if (
          mountedRef.current &&
          identityRef.current === userId &&
          requestIdRef.current === requestId &&
          !controller.signal.aborted
        ) {
          dispatch({
            type: 'load-error',
            userId,
            requestId,
            message: errorMessage(error),
          });
        }
      })
      .finally(() => {
        if (inFlightRef.current?.requestId === requestId) inFlightRef.current = null;
      });

    inFlightRef.current = { userId, requestId, page, promise };
    return promise;
  }, []);

  const syncIdentity = useCallback(
    (forceLoad = false) => {
      const sessionUser = getSessionUser();
      const nextUserId = sessionUser?.userId ?? null;
      const nextIsAdmin =
        Array.isArray(sessionUser?.roles) &&
        sessionUser.roles.some((role) => String(role).toUpperCase() === 'SITE_ADMIN');
      const nextIdentity = nextUserId ? `${nextUserId}:${nextIsAdmin ? 'admin' : 'user'}` : null;
      const changed = nextIdentity !== identityRef.current;
      const roleChanged = nextIsAdmin !== isAdminRef.current;

      if (changed || roleChanged) {
        identityRef.current = nextIdentity;
        isAdminRef.current = nextIsAdmin;
        identityVersionRef.current += 1;
        requestIdRef.current += 1;
        requestControllerRef.current?.abort();
        requestControllerRef.current = null;
        inFlightRef.current = null;
        mutationControllersRef.current.forEach((controller) => controller.abort());
        mutationControllersRef.current.clear();
        pendingMutationsRef.current.clear();
        dispatch({ type: 'identity-changed', userId: nextIdentity });
      }

      if (nextIdentity && (changed || roleChanged || forceLoad)) void load(nextIdentity);
    },
    [load],
  );

  useEffect(() => {
    mountedRef.current = true;
    syncIdentity(true);

    const onAuthChange = () => syncIdentity();
    const onStorage = (event) => {
      if (!event.key || event.key === 'bikia_access_token') syncIdentity();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && identityRef.current) {
        void load(identityRef.current, { silent: true });
      }
    };
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible' && identityRef.current) {
        void load(identityRef.current, { silent: true });
      }
    }, 5_000);

    window.addEventListener('bikia-auth-change', onAuthChange);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const mutationControllers = mutationControllersRef.current;
    return () => {
      mountedRef.current = false;
      identityVersionRef.current += 1;
      requestIdRef.current += 1;
      requestControllerRef.current?.abort();
      inFlightRef.current = null;
      mutationControllers.forEach((controller) => controller.abort());
      mutationControllers.clear();
      window.removeEventListener('bikia-auth-change', onAuthChange);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearInterval(poll);
    };
  }, [load, syncIdentity]);

  useEffect(() => {
    if (languageRef.current === lang) return;
    languageRef.current = lang;
    requestControllerRef.current?.abort();
    inFlightRef.current = null;
    requestIdRef.current += 1;
    if (identityRef.current) void load(identityRef.current);
  }, [lang, load]);

  const refresh = useCallback(() => {
    const userId = identityRef.current;
    if (userId) return load(userId);
    return Promise.resolve();
  }, [load]);

  const invalidateInFlightLoad = useCallback((userId) => {
    if (!inFlightRef.current) return;
    const requestId = ++requestIdRef.current;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    inFlightRef.current = null;
    dispatch({ type: 'load-invalidated', userId, requestId });
  }, []);

  useEffect(() => {
    const onRefresh = () => {
      void refresh();
    };
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [refresh]);

  const loadMore = useCallback(() => {
    const userId = identityRef.current;
    if (!userId || state.status === 'loading-more' || state.items.length >= state.total) {
      return Promise.resolve();
    }
    return load(userId, { page: state.page + 1, append: true });
  }, [load, state.items.length, state.page, state.status, state.total]);

  const runMutation = useCallback(async (key, operation, onSuccess) => {
    const userId = identityRef.current;
    if (!userId || pendingMutationsRef.current.has(key) || !mountedRef.current) return;

    const identityVersion = identityVersionRef.current;
    const controller = new AbortController();
    pendingMutationsRef.current.add(key);
    mutationControllersRef.current.set(key, controller);
    dispatch({ type: 'action-start', userId, key });

    try {
      const result = await operation({ signal: controller.signal });
      if (
        mountedRef.current &&
        identityRef.current === userId &&
        identityVersionRef.current === identityVersion &&
        !controller.signal.aborted
      ) {
        onSuccess(result, userId);
      }
    } catch (error) {
      if (
        mountedRef.current &&
        identityRef.current === userId &&
        identityVersionRef.current === identityVersion &&
        !controller.signal.aborted
      ) {
        dispatch({
          type: 'action-error',
          userId,
          key,
          message: errorMessage(error),
        });
      }
    } finally {
      pendingMutationsRef.current.delete(key);
      if (mutationControllersRef.current.get(key) === controller) {
        mutationControllersRef.current.delete(key);
      }
    }
  }, []);

  const markRead = useCallback(
    (notificationId) =>
      runMutation(
        `read:${notificationId}`,
        ({ signal }) =>
          markNotificationRead(notificationId, {
            signal,
            isAdmin: isAdminRef.current,
          }),
        (result, userId) => {
          invalidateInFlightLoad(userId);
          dispatch({
            type: 'mark-read',
            userId,
            notificationId,
            readAt: result?.data?.readAt ?? new Date().toISOString(),
          });
        },
      ),
    [invalidateInFlightLoad, runMutation],
  );

  const markAllRead = useCallback(
    () =>
      runMutation(
        'read-all',
        ({ signal }) =>
          markAllNotificationsRead({
            signal,
            isAdmin: isAdminRef.current,
          }),
        (_result, userId) => {
          invalidateInFlightLoad(userId);
          dispatch({
            type: 'mark-all-read',
            userId,
            readAt: new Date().toISOString(),
          });
        },
      ),
    [invalidateInFlightLoad, runMutation],
  );

  const remove = useCallback(
    (notificationId) =>
      runMutation(
        `delete:${notificationId}`,
        ({ signal }) =>
          deleteNotification(notificationId, {
            signal,
            isAdmin: isAdminRef.current,
          }),
        (_result, userId) => {
          invalidateInFlightLoad(userId);
          dispatch({ type: 'delete', userId, notificationId });
        },
      ),
    [invalidateInFlightLoad, runMutation],
  );

  return {
    ...state,
    isAuthenticated: Boolean(identityRef.current),
    isPending: (key) => state.pendingKeys.includes(key),
    refresh,
    loadMore,
    hasMore: state.items.length < state.total,
    markRead,
    markAllRead,
    remove,
  };
}
