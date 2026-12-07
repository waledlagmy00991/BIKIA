"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { getSessionUser } from "@/lib/auth/client";
import { ensureAccessToken } from "@/api/client";
import { createTicket, getTicket, listMyTickets, replyToTicket } from "@/api/support";
import LinkifiedText from "./LinkifiedText";
import { formatDateTime } from "@/components/orders/format";
import { getSocket } from "@/lib/socket";
import FlairButton from "@bikia/ui/FlairButton";
import styles from "./SupportChatWidget.module.css";
import { MiniChatSkeleton } from "@/components/shared/Skeletons";

const POLL_MS = 10000;
const WIDGET_SUBJECT = "Support chat";
const OPEN_STATUSES = new Set(["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"]);

const toBubble = (message, meId) => ({
  id: message.id,
  body: message.message ?? message.body ?? "",
  mine: message.mine ?? (meId ? message.sender?.id === meId || message.senderId === meId : Boolean(message.mine)),
  createdAt: message.createdAt,
});

export default function SupportChatWidget({ className = "", orderId = null, label = "" }) {
  const { t, lang } = usePreferences();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef(null);
  const meIdRef = useRef(null);
  const socketLiveRef = useRef(false);
  meIdRef.current = user?.id ?? user?.userId ?? null;

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  const loadTicket = useCallback(async (ticketId) => {
    const res = await getTicket(ticketId);
    const data = res?.data ?? {};
    setTicket({ id: data.id, status: data.status, description: data.description ?? "" });
    setMessages((data.messages ?? []).map((message) => toBubble(message, meIdRef.current)));
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const me = getSessionUser() ?? (await ensureAccessToken(), getSessionUser());
      setUser(me ?? null);
      if (!me) return;

      const listRes = await listMyTickets();
      const items = Array.isArray(listRes?.data?.items) ? listRes.data.items : Array.isArray(listRes?.data) ? listRes.data : [];
      const active = items.find((item) => {
        const subject = String(item?.subject ?? "");
        const subjectMatch = subject === WIDGET_SUBJECT || subject.startsWith("Preview video");
        if (!subjectMatch || !OPEN_STATUSES.has(String(item?.status ?? "").toUpperCase())) {
          return false;
        }
        if (!orderId) return true;
        const itemOrderId = item?.orderId ?? item?.order?.id ?? null;
        return itemOrderId != null && String(itemOrderId) === String(orderId);
      });
      if (active?.id) {
        await loadTicket(active.id);
      } else {
        setTicket(null);
        setMessages([]);
      }
    } catch {
      setTicket(null);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [loadTicket, orderId]);

  useEffect(() => {
    if (open) bootstrap();
  }, [open, bootstrap]);

  useEffect(() => {
    const openWidget = () => setOpen(true);
    window.addEventListener("bikia:open-support-chat", openWidget);
    return () => window.removeEventListener("bikia:open-support-chat", openWidget);
  }, []);

  useEffect(() => {
    if (!open || !ticket?.id || !OPEN_STATUSES.has(String(ticket.status).toUpperCase())) return undefined;
    const timer = setInterval(async () => {
      if (socketLiveRef.current) return;
      try {
        const res = await getTicket(ticket.id);
        const data = res?.data ?? {};
        const status = String(data.status ?? "").toUpperCase();
        setMessages((data.messages ?? []).map((message) => toBubble(message, meIdRef.current)));
        setTicket((prev) => ({ ...prev, status: data.status ?? prev?.status }));
        if (!OPEN_STATUSES.has(status)) {
          // ticket closed -> chat is cleared for the user
          setTicket(null);
          setMessages([]);
        }
      } catch {
        // keep last known state on transient failures
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [open, ticket?.id, ticket?.status]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, open, scrollToBottom]);

  // Socket.io: join the ticket room for instant staff replies and status changes.
  useEffect(() => {
    if (!open || !ticket?.id) return undefined;
    const ticketId = ticket.id;
    let disposed = false;
    let sock = null;

    getSocket().then((instance) => {
      if (disposed || !instance) return;
      sock = instance;
      const join = () => instance.emit('ticket:join', { ticketId });
      const onConnect = () => {
        join();
        socketLiveRef.current = true;
      };
      const onDisconnect = () => {
        socketLiveRef.current = false;
      };
      join();
      socketLiveRef.current = instance.connected;
      instance.on('connect', onConnect);
      instance.on('disconnect', onDisconnect);

      const onMessage = (payload) => {
        if (payload?.ticketId !== ticketId) return;
        setTicket((prev) => ({ ...prev, status: payload.ticketStatus ?? prev?.status }));
        if (payload.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === payload.message.id)
              ? prev
              : [...prev, toBubble(payload.message, meIdRef.current)],
          );
        }
      };
      const onStatus = (payload) => {
        if (payload?.ticketId !== ticketId || !payload?.status) return;
        setTicket((prev) => ({ ...prev, status: payload.status }));
      };
      instance.on('ticket:message', onMessage);
      instance.on('ticket:status', onStatus);

      return () => {
        instance.off('connect', onConnect);
        instance.off('disconnect', onDisconnect);
        instance.off('ticket:message', onMessage);
        instance.off('ticket:status', onStatus);
        instance.emit('ticket:leave', { ticketId });
      };
    });

    return () => {
      disposed = true;
      socketLiveRef.current = false;
      if (sock) sock.emit('ticket:leave', { ticketId });
    };
  }, [open, ticket?.id]);

  const ended = Boolean(ticket) && !OPEN_STATUSES.has(String(ticket.status).toUpperCase());
  const hasConversation = Boolean(ticket?.id);

  const showForm = Boolean(user) && !ended;

  const send = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    try {
      if (!ticket?.id) {
        const res = await createTicket({ subject: WIDGET_SUBJECT, description: text, ...(orderId ? { orderId } : {}) });
        const created = res?.data ?? {};
        setTicket({ id: created.id, status: created.status ?? "OPEN", description: text });
        setMessages((prev) => {
          const first = (created.messages ?? [])[0];
          const id = first?.id ?? created.firstMessageId ?? `local-${Date.now()}`;
          if (prev.some((m) => m.id === id)) return prev;
          return [
            ...prev,
            toBubble(
              first ?? { id, message: text, mine: true, createdAt: new Date().toISOString() },
              meIdRef.current,
            ),
          ];
        });
      } else {
        const sock = await getSocket();
        if (sock?.connected) {
          const ack = await new Promise((resolve) => {
            sock.timeout(8000).emit('ticket:message', { ticketId: ticket.id, message: text }, (err, res) => {
              resolve(err ? { ok: false, message: err.message } : res);
            });
          });
          if (ack?.ok === false) throw new Error(ack.message || t("support.sendError"));
          if (ack?.message) {
            setMessages((prev) =>
              prev.some((m) => m.id === ack.message.id)
                ? prev
                : [...prev, toBubble(ack.message, meIdRef.current)],
            );
          }
        } else {
          const res = await replyToTicket(ticket.id, text);
          const created = res?.data ?? {};
          setMessages((prev) => {
            if (created?.id && prev.some((m) => m.id === created.id)) return prev;
            return [...prev, toBubble({ ...created, mine: true }, meIdRef.current)];
          });
        }
      }
      setBody("");
      scrollToBottom();
    } catch (err) {
      if (err?.status === 409) {
        // An active ticket already exists — reopen it instead of failing silently.
        try {
          const listRes = await listMyTickets();
          const items = Array.isArray(listRes?.data?.items) ? listRes.data.items : Array.isArray(listRes?.data) ? listRes.data : [];
          const existing = items.find((item) => OPEN_STATUSES.has(String(item?.status ?? "").toUpperCase()));
          if (existing?.id) {
            await loadTicket(existing.id);
            setError("");
            return;
          }
        } catch {}
      }
      setError(err?.data?.message || err?.message || t("support.sendError"));
    } finally {
      setSending(false);
    }
  };

  const startNew = () => {
    setTicket(null);
    setMessages([]);
    setError("");
  };

  const bubbles = messages;

  return (
    <>
      <FlairButton type="button" className={`${label ? styles.navBtnLabel : styles.navBtn} ${className}`} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={t("support.widget.chat")}>
        {label || (
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
            <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
          </svg>
        )}
      </FlairButton>

      {open && typeof document !== "undefined" && createPortal(
        <div className={styles.panel} role="dialog" aria-label={t("support.widget.title")}>
          <div className={styles.head}>
            <span className={styles.headAvatar} aria-hidden="true">B</span>
            <span className={styles.headText}>
              <b>{t("support.widget.title")}</b>
              <small>{t("support.widget.online")}</small>
            </span>
            <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label={t("ord.close")}>×</button>
          </div>

          <div className={styles.thread} ref={scrollRef}>
            {loading ? (
              <MiniChatSkeleton />
            ) : !user ? (
              <div className={styles.note}>
                <p>{t("support.widget.login")}</p>
                <Link href="/login" className={styles.loginLink}>{t("support.widget.loginBtn")}</Link>
              </div>
            ) : ended ? (
              <div className={styles.note}>
                <p>{t("support.widget.ended")}</p>
                <button type="button" className={styles.newChatBtn} onClick={startNew}>
                  {t("support.widget.newChat")}
                </button>
              </div>
            ) : (
              <>
                {!hasConversation && (
                  <div className={styles.agentBubble}>
                    <p>{t("support.widget.start")}</p>
                  </div>
                )}
                {bubbles.map((message) => (
                  <div key={message.id} className={`${styles.bubble} ${message.mine ? styles.bubbleMine : ""}`}>
                    <p><LinkifiedText text={message.body} watchLabel={t("support.videoLink")} /></p>
                    <span className={styles.bubbleMeta}>
                      {!message.mine && <span className={styles.agentTag}>{t("support.widget.agent")}</span>}
                      {message.mine && <span className={styles.ticks}>✓✓</span>}
                      {message.createdAt ? formatDateTime(lang, message.createdAt) : ""}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>

          {user && !ended && showForm && (
            <form className={styles.form} onSubmit={send}>
              <input
                className={styles.input}
                value={body}
                maxLength={2000}
                placeholder={t("support.placeholder")}
                onChange={(event) => setBody(event.target.value)}
              />
              <button type="submit" className={styles.send} disabled={sending || !body.trim()}>
                {sending ? t("support.sending") : t("support.send")}
              </button>
            </form>
          )}
          {error && <p className={styles.error}>{error}</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
