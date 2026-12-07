'use client';

import { useCallback, useEffect, useState } from 'react';
import { listConversations } from '@/api/chats';
import { getSocket } from '@/lib/socket';

const POLL_MS = 20000;

export function useChatUnread(enabled = true) {
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    try {
      const response = await listConversations();
      const items = Array.isArray(response?.data) ? response.data : [];
      const total = items.reduce((sum, conversation) => sum + Math.max(0, Number(conversation.unreadCount ?? 0)), 0);
      setUnread(total);
    } catch {
      // keep last known count
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setUnread(0);
      return undefined;
    }
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled) return undefined;
    let activeSocket = null;
    const onActivity = () => load();
    getSocket()
      .then((sock) => {
        if (!sock) return;
        activeSocket = sock;
        sock.on('chat:activity', onActivity);
        sock.on('chat:closed', onActivity);
      })
      .catch(() => {});
    return () => {
      activeSocket?.off('chat:activity', onActivity);
      activeSocket?.off('chat:closed', onActivity);
    };
  }, [enabled, load]);

  return unread;
}
