"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { listConversations } from "@/api/chats";
import { formatDateTime } from "@/components/orders/format";
import styles from "./chat.module.css";

export default function ChatListClient() {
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

  if (state.loading) return <p className={styles.info}>{t("common.loading")}</p>;
  if (state.error) return <p className={styles.error}>{state.error || t("chat.loadError")}</p>;
  if (state.items.length === 0) return <p className={styles.empty}>{t("chat.empty")}</p>;

  return (
    <div className={styles.page}>
      {state.items.map((conversation) => (
        <article key={conversation.orderId} className={styles.card}>
          <div className={styles.head}>
            <div>
              <Link href={`/dashboard/chats/${conversation.orderId}`} className={styles.title}>
                {conversation.listing?.title || t("chat.title")}
              </Link>
              <p className={styles.meta}>
                {`${t("chat.with")} ${conversation.counterpartyCompany}`}
              </p>
              {conversation.lastMessage && (
                <p className={styles.meta}>
                  {formatDateTime(lang, conversation.lastMessage.createdAt)}
                </p>
              )}
            </div>
            <span className={styles.status}>
              {conversation.isOpen ? t("chat.open") : t("chat.closedLabel")}
            </span>
          </div>
          {conversation.lastMessage && (
            <p className={styles.body}>{conversation.lastMessage.body}</p>
          )}
          {!conversation.isOpen && (
            <p className={styles.closed}>
              {t(`chat.closed.${conversation.closedReason}`)}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
