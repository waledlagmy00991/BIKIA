"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { createTicket, listMyTickets } from "@/api/support";
import { formatDateTime } from "@/components/orders/format";
import FlairButton from "@bikia/ui/FlairButton";
import styles from "@/components/chat/chat.module.css";
import { ListSkeleton } from "@/components/shared/Skeletons";

export default function SupportListClient() {
  const { t, lang } = usePreferences();
  const router = useRouter();
  const [state, setState] = useState({ loading: true, items: [], error: "" });
  const [form, setForm] = useState({ subject: "", description: "" });
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await listMyTickets();
      setState({ loading: false, items: response?.data?.items ?? [], error: "" });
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

  const submit = async (event) => {
    event.preventDefault();
    const subject = form.subject.trim();
    const description = form.description.trim();
    if (!subject || !description) return;
    setCreating(true);
    setFailure("");
    try {
      const response = await createTicket({ subject, description });
      setForm({ subject: "", description: "" });
      const ticketId = response?.data?.id;
      if (ticketId) {
        router.push(`/dashboard/support/${ticketId}`);
        return;
      }
      await load();
    } catch (error) {
      setFailure(error?.data?.message ?? t("support.loadError"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={submit}>
        <h2 className={styles.title}>{t("support.new")}</h2>
        <label className={styles.label} htmlFor="support-subject">
          {t("support.subject")}
        </label>
        <input id="support-subject" className={styles.input} value={form.subject} maxLength={200} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
        <label className={styles.label} htmlFor="support-description">
          {t("support.description")}
        </label>
        <textarea id="support-description" className={styles.textarea} value={form.description} maxLength={5000} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        {failure && <p className={styles.error}>{failure}</p>}
        <div className={styles.actions}>
          <FlairButton type="submit" className={styles.btn} disabled={creating}>
            {creating ? t("support.creating") : t("support.create")}
          </FlairButton>
        </div>
      </form>

      {state.loading && <ListSkeleton rows={4} />}
      {state.error && <p className={styles.error}>{state.error || t("support.loadError")}</p>}
      {!state.loading && !state.error && state.items.length === 0 && (
        <p className={styles.empty}>{t("support.empty")}</p>
      )}
      {state.items.map((ticket) => (
        <article key={ticket.id} className={styles.card}>
          <div className={styles.head}>
            <div>
              <Link href={`/dashboard/support/${ticket.id}`} className={styles.title}>
                {ticket.subject}
              </Link>
              <p className={styles.meta}>{formatDateTime(lang, ticket.createdAt)}</p>
              {ticket.order?.listing?.title && (
                <p className={styles.meta}>
                  {`${t("support.order")}: ${ticket.order.listing.title}`}
                </p>
              )}
            </div>
            <span className={styles.status}>{t(`support.status.${ticket.status}`)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}
