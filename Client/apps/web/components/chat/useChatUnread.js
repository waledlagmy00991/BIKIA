'use client';

import { useEffect, useState } from 'react';
import { listConversations } from '@/api/chats';

const POLL_MS = 15000;

export function useChatUnread(enabled = true) {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setUnread(0);
      return undefined;
    }
    let alive = true;
    const load = async () => {
      try {
        const response = await listConversations();
        const items = Array.isArray(response?.data) ? response.data : [];
        const total = items.reduce((sum, conversation) => sum + Math.max(0, Number(conversation.unreadCount ?? 0)), 0);
        if (alive) setUnread(total);
      } catch {
        // keep last known count
      }
    };
    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled]);

  return unread;
}
