"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getConversation, sendChatMessage } from "@/api/chats";
import { getChatSocket } from "@/lib/chat-socket";
import { formatDateTime } from "@/components/orders/format";
import FlairButton from "@bikia/ui/FlairButton";
import styles from "./chat.module.css";

const REFRESH_MS = 15000;

export default function OrderChatClient({ orderId, onBack }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, conversation: null, error: "" });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [warning, setWarning] = useState("");
  const [socketReady, setSocketReady] = useState(false);

  const appendMessage = useCallback((message) => {
    if (!message?.id) return;
    setState((prev) => {
      const conversation = prev.conversation;
      if (!conversation) return prev;
      if (conversation.messages.some((item) => item.id === message.id)) return prev;
      return {
        ...prev,
        conversation: { ...conversation, messages: [...conversation.messages, message] },
      };
    });
  }, []);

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

  useEffect(() => {
    let cancelled = false;
    let activeSocket = null;

    const onMessage = (payload) => {
      if (payload?.orderId === orderId) appendMessage(payload.message);
    };

    getChatSocket()
      .then(async (sock) => {
        if (!sock || cancelled) return;
        activeSocket = sock;
        sock.on("chat:message", onMessage);
        const result = await new Promise((resolve) => {
          sock.emit("chat:join", { orderId }, (ack) => resolve(ack));
        });
        if (!cancelled && result?.ok) setSocketReady(true);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      setSocketReady(false);
      activeSocket?.off("chat:message", onMessage);
      activeSocket?.emit("chat:leave", { orderId });
    };
  }, [orderId, appendMessage]);

  const send = async (event) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSending(true);
    setWarning("");
    try {
      const sock = socketReady ? await getChatSocket() : null;
      if (sock?.connected) {
        const ack = await new Promise((resolve) => {
          sock.emit("chat:send", { orderId, body: trimmed }, (res) => resolve(res));
        });
        if (!ack?.ok) {
          const code = ack?.code;
          setWarning(code === "CHAT_CONTACT_BLOCKED" ? t("chat.blocked") : ack?.error ?? "");
          return;
        }
        appendMessage(ack.message);
      } else {
        const response = await sendChatMessage(orderId, trimmed);
        appendMessage(response?.data?.message);
      }
      setBody("");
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
      {onBack ? (
        <button type="button" className={styles.backLink} onClick={onBack}>
          {t("chat.title")}
        </button>
      ) : (
        <Link href="/dashboard/chats" className={styles.backLink}>
          {t("chat.title")}
        </Link>
      )}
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

        <div className={styles.waThread}>
          {conversation.messages.length === 0 && (
            <p className={styles.empty}>{t("chat.empty")}</p>
          )}
          {conversation.messages.map((message) => (
            <div
              key={message.id}
              className={`${styles.waMsg} ${message.mine ? styles.waMsgMine : styles.waMsgTheirs}`}
            >
              <p className={styles.body}>{message.body}</p>
              <span className={styles.waMsgMeta}>
                {message.mine && <span className={styles.waTicks}>✓✓</span>}
                {formatDateTime(lang, message.createdAt)}
              </span>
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
