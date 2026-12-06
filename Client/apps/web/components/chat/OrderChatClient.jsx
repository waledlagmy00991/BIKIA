"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getConversation, sendChatMessage } from "@/api/chats";
import { getSocket } from "@/lib/socket";
import { formatDateTime } from "@/components/orders/format";
import MessageAvatar from "./MessageAvatar";
import { ChatSkeleton } from "@/components/shared/Skeletons";
import Icon from "../../../Dashboard/components/shared/sections/icons";
import "../../../Dashboard/components/shared/sections/Messages/chat.css";
import "../../../Dashboard/components/roles/SupportDashboard/support.css";
import styles from "./chat.module.css";

const REFRESH_MS = 15000;

export default function OrderChatClient({ orderId, onBack }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, conversation: null, error: "" });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [warning, setWarning] = useState("");
  const [socketReady, setSocketReady] = useState(false);
  const messagesRef = useRef(null);
  const dir = lang === "ar" ? "rtl" : "ltr";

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
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    let activeSocket = null;

    const onMessage = (payload) => {
      if (payload?.orderId === orderId) appendMessage(payload.message);
    };

    getSocket()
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
      const sock = socketReady ? await getSocket() : null;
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

  const conversation = state.conversation;
  const messages = conversation?.messages ?? [];

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, orderId]);

  if (state.loading) return <ChatSkeleton />;
  if (state.error) return <p className={styles.error}>{state.error || t("chat.loadError")}</p>;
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
      <div className="ch-root sup-orderchat" dir={dir}>
        <section className="ch-window" aria-label={conversation.listing?.title ?? t("chat.title")}>
          <header className="ch-winHead">
            <span className="ch-avatar" aria-hidden="true">
              <Icon name="chat" size={22} />
            </span>
            <div className="ch-winTitle">
              <strong>{conversation.listing?.title ?? conversation.counterpartyCompany}</strong>
              <small>
                {`${t("chat.with")} ${conversation.counterpartyCompany}`}
                {conversation.orderStatus ? ` · ${conversation.orderStatus}` : ""}
              </small>
            </div>
            <span className={styles.status}>
              {conversation.isOpen ? t("chat.open") : t("chat.closedLabel")}
            </span>
          </header>

          <div className="ch-messages sup-inboxMessages" role="log" aria-live="polite" ref={messagesRef}>
            {messages.length === 0 && <p className={styles.empty}>{t("chat.empty")}</p>}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`sup-msg ${message.mine ? "sup-msgEnd" : ""}`}
              >
                <MessageAvatar name={message.sender?.name} avatarUrl={message.sender?.avatarUrl} />
                <div className={`sup-bubble ${message.mine ? "sup-bubbleMine" : ""}`}>
                  <div className="sup-bubbleMeta">
                    <strong>{message.sender?.name ?? (message.mine ? t("chat.you") : conversation.counterpartyCompany)}</strong>
                    <small>{formatDateTime(lang, message.createdAt)}</small>
                  </div>
                  <p>{message.body}</p>
                </div>
              </div>
            ))}
          </div>

          {!conversation.isOpen && (
            <p className="sup-muted sup-inboxClosed">
              {t(`chat.closed.${conversation.closedReason}`)}
            </p>
          )}

          {conversation.isOpen && (
            <form
              className="ch-composer"
              onSubmit={(event) => {
                event.preventDefault();
                send(event);
              }}
            >
              <div className="ch-inputRow">
                <textarea
                  rows={1}
                  value={body}
                  maxLength={2000}
                  placeholder={t("chat.placeholder")}
                  aria-label={t("chat.placeholder")}
                  onChange={(event) => setBody(event.target.value)}
                />
                <button
                  type="submit"
                  className="ch-send"
                  aria-label={t("chat.send")}
                  disabled={sending || !body.trim()}
                >
                  <Icon name="send" size={20} className="ch-flip" />
                </button>
              </div>
              {warning && <p className={styles.warning}>{warning}</p>}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
