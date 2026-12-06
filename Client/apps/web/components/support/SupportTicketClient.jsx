"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getTicket, replyToTicket } from "@/api/support";
import { formatDateTime } from "@/components/orders/format";
import MessageAvatar from "@/components/chat/MessageAvatar";
import LinkifiedText from "./LinkifiedText";
import { ChatSkeleton } from "@/components/shared/Skeletons";
import Icon from "../../../Dashboard/components/shared/sections/icons";
import "../../../Dashboard/components/shared/sections/Messages/chat.css";
import "../../../Dashboard/components/roles/SupportDashboard/support.css";
import styles from "@/components/chat/chat.module.css";

const REFRESH_MS = 15000;

export default function SupportTicketClient({ ticketId }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, ticket: null, error: "" });
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");
  const messagesRef = useRef(null);
  const dir = lang === "ar" ? "rtl" : "ltr";

  const load = useCallback(async () => {
    try {
      const response = await getTicket(ticketId);
      setState({ loading: false, ticket: response?.data ?? null, error: "" });
    } catch (error) {
      setState({ loading: false, ticket: null, error: error?.data?.message ?? "" });
    }
  }, [ticketId]);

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

  const ticket = state.ticket;
  const messages = ticket?.messages ?? [];

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, ticketId]);

  const send = async (event) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    setSending(true);
    setFailure("");
    try {
      await replyToTicket(ticketId, trimmed);
      setMessage("");
      await load();
    } catch (error) {
      setFailure(error?.data?.message ?? t("support.loadError"));
    } finally {
      setSending(false);
    }
  };

  if (state.loading) return <ChatSkeleton />;
  if (state.error) return <p className={styles.error}>{state.error || t("support.loadError")}</p>;
  if (!ticket) return <p className={styles.empty}>{t("support.empty")}</p>;

  const closed = ["RESOLVED", "CLOSED"].includes(ticket.status);
  const waiting = ticket.status === "OPEN";

  return (
    <div className={styles.page}>
      <Link href="/dashboard/support" className={styles.backLink}>
        {t("support.back")}
      </Link>
      <div className="ch-root sup-orderchat" dir={dir}>
        <section className="ch-window" aria-label={ticket.subject}>
          <header className="ch-winHead">
            <span className="ch-avatar" aria-hidden="true">
              <Icon name="chat" size={22} />
            </span>
            <div className="ch-winTitle">
              <strong>{ticket.subject}</strong>
              <small>
                {formatDateTime(lang, ticket.createdAt)}
                {ticket.order?.listing?.title ? ` · ${t("support.order")}: ${ticket.order.listing.title}` : ""}
              </small>
            </div>
            <span className={styles.status}>{t(`support.status.${ticket.status}`)}</span>
          </header>

          <div className="ch-messages sup-inboxMessages" role="log" aria-live="polite" ref={messagesRef}>
            {messages.length === 0 && <p className={styles.empty}>{t("support.empty")}</p>}
            {messages.map((item) => (
              <div
                key={item.id}
                className={`sup-msg ${item.mine ? "sup-msgEnd" : ""}`}
              >
                <MessageAvatar name={item.sender?.name} avatarUrl={item.sender?.avatarUrl} />
                <div className={`sup-bubble ${item.mine ? "sup-bubbleMine" : ""}`}>
                  <div className="sup-bubbleMeta">
                    <strong>{item.sender?.name ?? (item.mine ? t("chat.you") : "—")}</strong>
                    <small>{formatDateTime(lang, item.createdAt)}</small>
                  </div>
                  <p><LinkifiedText text={item.message} watchLabel={t("support.videoLink")} /></p>
                </div>
              </div>
            ))}
          </div>

          {closed && <p className="sup-muted sup-inboxClosed">{t("support.closedNote")}</p>}
          {waiting && <p className="sup-muted sup-inboxClosed">{t("support.openNote")}</p>}

          {!closed && !waiting && (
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
                  value={message}
                  maxLength={5000}
                  placeholder={t("support.placeholder")}
                  aria-label={t("support.placeholder")}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <button
                  type="submit"
                  className="ch-send"
                  aria-label={t("support.send")}
                  disabled={sending || !message.trim()}
                >
                  <Icon name="send" size={20} className="ch-flip" />
                </button>
              </div>
              {failure && <p className={styles.error}>{failure}</p>}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
