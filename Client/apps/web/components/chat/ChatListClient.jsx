"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { listConversations } from "@/api/chats";
import { getSocket } from "@/lib/socket";
import { formatRelativeTime } from "@/components/orders/format";
import { playMessageSound } from "./chat-sound";
import styles from "./chat.module.css";

const POLL_MS = 8000;

function initialsOf(name) {
  return String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase() || "B";
}

export default function ChatListClient({ onSelect, embedded = false, activeOrderId = null }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, items: [], error: "" });
  const seenRef = useRef(null);
  const socketRef = useRef(null);
  const listClass = embedded ? styles.waPane : styles.waPage;

  const load = useCallback(async (notify = false) => {
    try {
      const response = await listConversations();
      const items = Array.isArray(response?.data) ? response.data : [];
      if (notify && seenRef.current) {
        const hasFreshIncoming = items.some((conversation) => {
          const last = conversation.lastMessage;
          return last && !last.mine && last.id && !seenRef.current.has(last.id);
        });
        if (hasFreshIncoming) playMessageSound();
      }
      seenRef.current = new Set(items.map((conversation) => conversation.lastMessage?.id).filter(Boolean));
      setState({ loading: false, items, error: "" });
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: error?.data?.message ?? "" }));
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (socketRef.current?.connected) return;
      load(true);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    let activeSocket = null;
    const onActivity = () => load(true);
    getSocket()
      .then((sock) => {
        if (!sock) return;
        activeSocket = sock;
        socketRef.current = sock;
        sock.on("chat:activity", onActivity);
        sock.on("chat:closed", onActivity);
      })
      .catch(() => {});
    return () => {
      socketRef.current = null;
      activeSocket?.off("chat:activity", onActivity);
      activeSocket?.off("chat:closed", onActivity);
    };
  }, [load]);

  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [load]);

  if (state.loading) {
    return (
      <div className={listClass}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.waSkeleton}>
            <span className={styles.waSkeletonAvatar} />
            <span className={styles.waSkeletonBody}>
              <span className={styles.waSkeletonLine} style={{ width: "55%" }} />
              <span className={styles.waSkeletonLine} style={{ width: "80%" }} />
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (state.error) return <p className={styles.error}>{state.error || t("chat.loadError")}</p>;
  if (state.items.length === 0) return <p className={styles.empty}>{t("chat.empty")}</p>;

  return (
    <div className={listClass}>
      {state.items.map((conversation) => {
        const name = conversation.counterpartyCompany || t("chat.title");
        const lastBody = conversation.lastMessage?.body ?? "";
        const lastMine = Boolean(conversation.lastMessage?.mine);
        const lastAt = conversation.lastMessage?.createdAt ?? conversation.updatedAt ?? conversation.createdAt;
        const unreadCount = Math.max(0, Number(conversation.unreadCount ?? 0));
        const unread = unreadCount > 0;
        const rowBody = (
          <>
            <span className={`${styles.waAvatar} ${conversation.isOpen ? "" : styles.waAvatarClosed}`} aria-hidden="true">
              {initialsOf(name)}
            </span>
            <span className={styles.waMain}>
              <span className={styles.waTop}>
                <span className={`${styles.waName} ${unread ? styles.waNameUnread : ""}`}>{name}</span>
                <span className={styles.waTime}>
                  {lastAt ? formatRelativeTime(lang, lastAt) : ""}
                  {unread && <span className={styles.waBadge}>{unreadCount > 9 ? "9+" : unreadCount}</span>}
                </span>
              </span>
              <span className={styles.waBottom}>
                <span className={`${styles.waPreview} ${unread ? styles.waPreviewUnread : ""}`}>
                  {lastMine && (
                    <span className={`${styles.waTicks} ${conversation.lastMessage?.read === false ? styles.waTicksPending : ""}`}>✓✓</span>
                  )}
                  {conversation.listing?.title ? `${conversation.listing.title} — ` : ""}
                  {lastBody || t("chat.noMessages")}
                </span>
                {!conversation.isOpen && (
                  <span className={styles.waClosed}>{t("chat.closedShort")}</span>
                )}
              </span>
            </span>
          </>
        );
        const rowClass = `${styles.waRow}${unread ? ` ${styles.waRowUnread}` : ""}${conversation.orderId === activeOrderId ? ` ${styles.waRowActive}` : ""}`;
        if (onSelect) {
          return (
            <button
              key={conversation.orderId}
              type="button"
              className={`${rowClass} ${styles.waRowBtn}`}
              onClick={() => onSelect(conversation.orderId)}
            >
              {rowBody}
            </button>
          );
        }
        return (
          <Link
            key={conversation.orderId}
            href={`/dashboard/chats/${conversation.orderId}`}
            className={rowClass}
          >
            {rowBody}
          </Link>
        );
      })}
    </div>
  );
}
