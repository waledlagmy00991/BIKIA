"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getConversation, sendChatMessage } from "@/api/chats";
import { getSocket } from "@/lib/socket";
import { getSessionUser } from "@/lib/auth/client";
import { formatDateTime } from "@/components/orders/format";
import MessageAvatar from "./MessageAvatar";
import { playMessageSound } from "./chat-sound";
import Icon from "../../../Dashboard/components/shared/sections/icons";
import "../../../Dashboard/components/shared/sections/Messages/chat.css";
import "../../../Dashboard/components/roles/SupportDashboard/support.css";
import styles from "./chat.module.css";

const REFRESH_MS = 8000;

export default function OrderChatClient({ orderId, onBack, fillViewport = false }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, conversation: null, error: "" });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [warning, setWarning] = useState("");
  const [socketReady, setSocketReady] = useState(false);
  const messagesRef = useRef(null);
  const joinedRef = useRef(false);
  const dir = lang === "ar" ? "rtl" : "ltr";

  const myIdRef = useRef(getSessionUser()?.userId ?? null);

  const appendMessage = useCallback((message) => {
    if (!message?.id) return;
    const myId = myIdRef.current;
    const mine = message.senderId && myId ? message.senderId === myId : Boolean(message.mine);
    const normalized = mine === Boolean(message.mine) ? message : { ...message, mine };
    setState((prev) => {
      const conversation = prev.conversation;
      if (!conversation) return prev;
      if (conversation.messages.some((item) => item.id === message.id)) return prev;
      if (!normalized.mine) playMessageSound();
      return {
        ...prev,
        conversation: { ...conversation, messages: [...conversation.messages, normalized] },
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
    const timer = setInterval(() => {
      if (joinedRef.current) return;
      load();
    }, REFRESH_MS);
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
    const onRead = (payload) => {
      if (payload?.orderId !== orderId || !payload?.readAt) return;
      if (payload.readerId && payload.readerId === myIdRef.current) return;
      setState((prev) => {
        const conversation = prev.conversation;
        if (!conversation) return prev;
        const nextMs = new Date(payload.readAt).getTime();
        const currentMs = conversation.peerLastReadAt ? new Date(conversation.peerLastReadAt).getTime() : 0;
        if (nextMs <= currentMs) return prev;
        return { ...prev, conversation: { ...conversation, peerLastReadAt: payload.readAt } };
      });
    };
    const onActivity = (payload) => {
      if (payload?.orderId === orderId) load();
    };
    const join = (sock) => {
      sock.emit("chat:join", { orderId }, (ack) => {
        if (cancelled) return;
        joinedRef.current = Boolean(ack?.ok);
        setSocketReady(joinedRef.current);
      });
    };
    const onConnect = () => {
      if (activeSocket) join(activeSocket);
    };
    const onDisconnect = () => {
      joinedRef.current = false;
      setSocketReady(false);
    };

    getSocket()
      .then((sock) => {
        if (!sock || cancelled) return;
        activeSocket = sock;
        sock.on("chat:message", onMessage);
        sock.on("chat:read", onRead);
        sock.on("chat:activity", onActivity);
        sock.on("chat:closed", onActivity);
        sock.on("connect", onConnect);
        sock.on("disconnect", onDisconnect);
        join(sock);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      joinedRef.current = false;
      setSocketReady(false);
      activeSocket?.off("chat:message", onMessage);
      activeSocket?.off("chat:read", onRead);
      activeSocket?.off("chat:activity", onActivity);
      activeSocket?.off("chat:closed", onActivity);
      activeSocket?.off("connect", onConnect);
      activeSocket?.off("disconnect", onDisconnect);
      activeSocket?.emit("chat:leave", { orderId });
    };
  }, [orderId, appendMessage, load]);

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
  const peerReadMs = conversation?.peerLastReadAt ? new Date(conversation.peerLastReadAt).getTime() : 0;
  const isMessageRead = (message) => {
    if (peerReadMs > 0 && message.createdAt) {
      return new Date(message.createdAt).getTime() <= peerReadMs;
    }
    return Boolean(message.read);
  };

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, orderId]);

  if (state.loading) {
    return (
      <div className={`${styles.chatPage} ${fillViewport ? styles.chatPageFill : ""}`}>
        <div className="ch-root sup-orderchat" aria-busy="true">
          <section className="ch-window">
            <header className="ch-winHead">
              <span className={`${styles.waSkeletonAvatar} ${styles.chatSkeletonAvatar}`} />
              <div className={styles.chatSkeletonHead}>
                <span className={styles.waSkeletonLine} style={{ width: "40%" }} />
                <span className={styles.waSkeletonLine} style={{ width: "60%" }} />
              </div>
            </header>
            <div className="ch-messages sup-inboxMessages">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`${styles.waSkeletonLine} ${styles.chatSkeletonBubble} ${i % 2 ? styles.chatSkeletonBubbleMine : ""}`}
                  style={{ width: `${45 + ((i * 17) % 35)}%` }}
                />
              ))}
            </div>
            <div className="ch-composer">
              <div className="ch-inputRow">
                <span className={`${styles.waSkeletonLine} ${styles.chatSkeletonInput}`} />
                <span className={`${styles.waSkeletonAvatar} ${styles.chatSkeletonSend}`} />
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }
  if (state.error) return <p className={styles.error}>{state.error || t("chat.loadError")}</p>;
  if (!conversation) return <p className={styles.empty}>{t("chat.empty")}</p>;

  return (
    <div className={`${styles.chatPage} ${fillViewport ? styles.chatPageFill : ""}`}>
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
                    <small>
                      {formatDateTime(lang, message.createdAt)}
                      {message.mine && (
                        <span className={`${styles.waTicks} ${isMessageRead(message) ? "" : styles.waTicksPending}`}> ✓✓</span>
                      )}
                    </small>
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
