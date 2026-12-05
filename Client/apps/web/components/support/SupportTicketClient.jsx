"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getTicket, replyToTicket } from "@/api/support";
import { formatDateTime } from "@/components/orders/format";
import FlairButton from "@bikia/ui/FlairButton";
import styles from "@/components/chat/chat.module.css";

const REFRESH_MS = 15000;

export default function SupportTicketClient({ ticketId }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ loading: true, ticket: null, error: "" });
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");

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

  if (state.loading) return <p className={styles.info}>{t("common.loading")}</p>;
  if (state.error) return <p className={styles.error}>{state.error || t("support.loadError")}</p>;

  const ticket = state.ticket;
  if (!ticket) return <p className={styles.empty}>{t("support.empty")}</p>;

  const closed = ["RESOLVED", "CLOSED"].includes(ticket.status);
  const waiting = ticket.status === "OPEN";

  return (
    <div className={styles.page}>
      <Link href="/dashboard/support" className={styles.backLink}>
        {t("support.back")}
      </Link>
      <article className={styles.card}>
        <div className={styles.head}>
          <div>
            <h2 className={styles.title}>{ticket.subject}</h2>
            <p className={styles.meta}>{formatDateTime(lang, ticket.createdAt)}</p>
            {ticket.order?.listing?.title && (
              <p className={styles.meta}>
                {`${t("support.order")}: ${ticket.order.listing.title}`}
              </p>
            )}
          </div>
          <span className={styles.status}>{t(`support.status.${ticket.status}`)}</span>
        </div>

        <div className={styles.messages}>
          <div className={styles.message}>
            <span className={styles.author}>{formatDateTime(lang, ticket.createdAt)}</span>
            <p className={styles.body}>{ticket.description}</p>
          </div>
          {(ticket.messages ?? []).map((item) => (
            <div key={item.id} className={`${styles.message} ${item.mine ? styles.mine : ""}`}>
              <span className={styles.author}>
                {`${item.sender?.name ?? ""} · ${formatDateTime(lang, item.createdAt)}`}
              </span>
              <p className={styles.body}>{item.message}</p>
            </div>
          ))}
        </div>

        {closed && <p className={styles.closed}>{t("support.closedNote")}</p>}
        {waiting && <p className={styles.closed}>{t("support.openNote")}</p>}

        {!closed && !waiting && (
          <form className={styles.form} onSubmit={send}>
            <textarea className={styles.textarea} value={message} maxLength={5000} placeholder={t("support.placeholder")} onChange={(event) => setMessage(event.target.value)} />
            {failure && <p className={styles.error}>{failure}</p>}
            <div className={styles.actions}>
              <FlairButton type="submit" className={styles.btn} disabled={sending || !message.trim()}>
                {sending ? t("support.sending") : t("support.send")}
              </FlairButton>
            </div>
          </form>
        )}
      </article>
    </div>
  );
}
