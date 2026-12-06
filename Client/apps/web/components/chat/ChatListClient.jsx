"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { listConversations } from "@/api/chats";
import { formatRelativeTime } from "@/components/orders/format";
import styles from "./chat.module.css";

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

export default function ChatListClient({ onSelect }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, items: [], error: "" });

  const load = useCallback(async () => {
    try {
      const response = await listConversations();
      setState({ loading: false, items: response?.data ?? [], error: "" });
    } catch (error) {
      setState({ loading: false, items: [], error: error?.data?.message ?? "" });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [load]);

  if (state.loading) {
    return (
      <div className={styles.waPage}>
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
    <div className={styles.waPage}>
      {state.items.map((conversation) => {
        const name = conversation.counterpartyCompany || t("chat.title");
        const lastBody = conversation.lastMessage?.body ?? "";
        const lastMine = Boolean(conversation.lastMessage?.mine);
        const lastAt = conversation.lastMessage?.createdAt ?? conversation.updatedAt ?? conversation.createdAt;
        const rowBody = (
          <>
            <span className={`${styles.waAvatar} ${conversation.isOpen ? "" : styles.waAvatarClosed}`} aria-hidden="true">
              {initialsOf(name)}
            </span>
            <span className={styles.waMain}>
              <span className={styles.waTop}>
                <span className={styles.waName}>{name}</span>
                <span className={styles.waTime}>
                  {lastAt ? formatRelativeTime(lang, lastAt) : ""}
                </span>
              </span>
              <span className={styles.waBottom}>
                <span className={styles.waPreview}>
                  {lastMine && <span className={styles.waTicks}>✓✓</span>}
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
        if (onSelect) {
          return (
            <button
              key={conversation.orderId}
              type="button"
              className={`${styles.waRow} ${styles.waRowBtn}`}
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
            className={styles.waRow}
          >
            {rowBody}
          </Link>
        );
      })}
    </div>
  );
}
