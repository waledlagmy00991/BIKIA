"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getConversation, sendChatMessage } from "@/api/chats";
import { formatDateTime } from "@/components/orders/format";
import FlairButton from "@bikia/ui/FlairButton";
import styles from "./chat.module.css";

const REFRESH_MS = 15000;

export default function OrderChatClient({ orderId }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, conversation: null, error: "" });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [warning, setWarning] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await getConversation(orderId);
      setState({
        loading: false,
        conversation: response?.data?.conversation ?? null,
        error: "",
      });
    } catch (error) {
      setState({ loading: false, conversation: null, error: error?.data?.message ?? "" });
    }
  }, [orderId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const send = async (event) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSending(true);
    setWarning("");
    try {
      await sendChatMessage(orderId, trimmed);
      setBody("");
      await load();
    } catch (error) {
      const code = error?.data?.code;
      setWarning(code === "CHAT_CONTACT_BLOCKED" ? t("chat.blocked") : error?.data?.message ?? "");
    } finally {
      setSending(false);
    }
  };

  if (state.loading) return <p className={styles.info}>{t("common.loading")}</p>;
  if (state.error) return <p className={styles.error}>{state.error || t("chat.loadError")}</p>;

  const conversation = state.conversation;
  if (!conversation) return <p className={styles.empty}>{t("chat.empty")}</p>;

  return (
    <div className={styles.page}>
      <Link href="/dashboard/chats" className={styles.backLink}>
        {t("chat.title")}
      </Link>
      <article className={styles.card}>
        <div className={styles.head}>
          <div>
            <h2 className={styles.title}>{conversation.listing?.title}</h2>
            <p className={styles.meta}>
              {`${t("chat.with")} ${conversation.counterpartyCompany}`}
            </p>
          </div>
          <span className={styles.status}>
            {conversation.isOpen ? t("chat.open") : t("chat.closedLabel")}
          </span>
        </div>

        <div className={styles.messages}>
          {conversation.messages.length === 0 && (
            <p className={styles.empty}>{t("chat.empty")}</p>
          )}
          {conversation.messages.map((message) => (
            <div key={message.id} className={`${styles.message} ${message.mine ? styles.mine : ""}`}>
              <span className={styles.author}>
                {`${message.senderName} · ${formatDateTime(lang, message.createdAt)}`}
              </span>
              <p className={styles.body}>{message.body}</p>
            </div>
          ))}
        </div>

        {!conversation.isOpen && (
          <p className={styles.closed}>{t(`chat.closed.${conversation.closedReason}`)}</p>
        )}

        {conversation.isOpen && (
          <form className={styles.form} onSubmit={send}>
            <textarea className={styles.textarea} value={body} maxLength={2000} placeholder={t("chat.placeholder")} onChange={(event) => setBody(event.target.value)} />
            {warning && <p className={styles.warning}>{warning}</p>}
            <div className={styles.actions}>
              <FlairButton type="submit" className={styles.btn} disabled={sending || !body.trim()}>
                {sending ? t("chat.sending") : t("chat.send")}
              </FlairButton>
            </div>
          </form>
        )}
      </article>
    </div>
  );
}
