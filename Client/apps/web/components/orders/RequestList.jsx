"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { ensureAccessToken } from "@/api/client";
import { confirmOrderDelivery, reportOrderNotReceived } from "@/api/orders";
import OrderSupportButton from "./OrderSupportButton";
import FlairButton from "@bikia/ui/FlairButton";
import { countdownText, formatDateTime, money } from "./format";
import styles from "./orders.module.css";

function useLiveNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export default function RequestList({ requests, view }) {
  const { t, lang } = usePreferences();
  const router = useRouter();
  const [busyId, setBusyId] = useState("");
  const [failure, setFailure] = useState({ id: "", code: "", message: "" });
  const [reportingId, setReportingId] = useState("");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState({ id: "", key: "", ticketId: "" });
  const lastRefresh = useRef(0);
  const hasAccepted = requests.some((request) => request.status === "accepted");
  const now = useLiveNow(hasAccepted);

  useEffect(() => {
    const overdue = requests.some(
      (request) =>
        request.status === "accepted" &&
        request.deadline &&
        request.deadline <= now,
    );
    if (!overdue || Date.now() - lastRefresh.current < 3000) return;
    lastRefresh.current = Date.now();
    router.refresh();
  }, [requests, now, router]);

  const respond = async (request, action) => {
    setBusyId(request.id);
    setFailure({ id: "", code: "", message: "" });
    try {
      const token = await ensureAccessToken();
      const response = await fetch("/api/purchase-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action,
          requestId: request.id,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFailure({
          id: request.id,
          code: payload.code ?? "unavailableService",
        });
        return;
      }
      router.refresh();
    } catch (error) {
      setFailure({
        id: request.id,
        code: error?.data?.code ?? "unavailableService",
        message: error?.data?.error ?? "",
      });
    } finally {
      setBusyId("");
    }
  };

  const confirmDelivery = async (request) => {
    setBusyId(request.id);
    setFailure({ id: "", code: "", message: "" });
    setNotice({ id: "", key: "", ticketId: "" });
    try {
      await confirmOrderDelivery(request.orderId);
      setNotice({ id: request.id, key: "orders.deliveredDone", ticketId: "" });
      router.refresh();
    } catch (error) {
      setFailure({
        id: request.id,
        code: "delivery",
        message: error?.data?.message ?? "",
      });
    } finally {
      setBusyId("");
    }
  };

  const toggleReport = (requestId) => {
    setReportingId(reportingId === requestId ? "" : requestId);
    setReason("");
  };

  const submitNotReceived = async (request) => {
    const trimmed = reason.trim();
    if (!trimmed) return;
    setBusyId(request.id);
    setFailure({ id: "", code: "", message: "" });
    setNotice({ id: "", key: "", ticketId: "" });
    try {
      const response = await reportOrderNotReceived(request.orderId, trimmed);
      setReportingId("");
      setReason("");
      setNotice({
        id: request.id,
        key: "orders.notReceivedDone",
        ticketId: response?.data?.ticket?.id ?? "",
      });
      router.refresh();
    } catch (error) {
      setFailure({
        id: request.id,
        code: "delivery",
        message: error?.data?.message ?? "",
      });
    } finally {
      setBusyId("");
    }
  };

  if (requests.length === 0)
    return <p className={styles.empty}>{t("orders.empty")}</p>;

  return (
    <ul className={styles.list}>
      {requests.map((request) => {
        const accepted = request.status === "accepted";
        const remaining =
          accepted && request.deadline ? request.deadline - now : 0;
        const shipping = request.shippingStatus ?? "";
        const inEscrow = request.orderStatus === "ESCROW";
        const buyerDecides =
          view === "buyer" &&
          inEscrow &&
          ["PROCESSING", "SHIPPED"].includes(request.shippingStatus ?? "");
        return (
          <li key={request.id} className={styles.card}>
            <div className={styles.cardHead}>
              <div>
                <Link href={`/listings/${request.listingId}`} className={styles.listingTitle}>
                  {request.listingTitle}
                </Link>
                <p className={styles.meta}>
                  {formatDateTime(lang, request.createdAt)}
                </p>
              </div>
              <span className={`${styles.status} ${styles[`status_${request.status}`]}`}>
                {t(`orders.status.${request.status}`)}
              </span>
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>{t("orders.qty")}</dt>
                <dd>{`${request.quantity} ${request.unit ?? ""}`.trim()}</dd>
              </div>
              <div>
                <dt>{t("orders.unitPrice")}</dt>
                <dd>{money(request.unitPrice)}</dd>
              </div>
              {request.total != null && (
                <div>
                  <dt>{t("orders.total")}</dt>
                  <dd>{money(request.total)}</dd>
                </div>
              )}
              {accepted && request.deadline && (
                <div>
                  <dt>{t("orders.deadline")}</dt>
                  <dd>{formatDateTime(lang, request.deadline)}</dd>
                </div>
              )}
              {inEscrow && shipping && (
                <div>
                  <dt>{t("orders.shipping")}</dt>
                  <dd>{t(`orders.shipping.${shipping}`)}</dd>
                </div>
              )}
            </dl>
            {request.noteToSeller && (
              <p className={styles.note}>
                <b>{t("orders.note")}:</b> {request.noteToSeller}
              </p>
            )}
            {accepted && (
              <p className={styles.countdown}>
                {t("orders.expiresIn")}: <b>{countdownText(remaining)}</b>
              </p>
            )}
            {view === "buyer" && accepted && (
              <div className={styles.actions}>
                <FlairButton href={`/purchases/${request.id}/pay`} className={styles.actionBtn}>
                  {t("orders.pay")}
                </FlairButton>
              </div>
            )}
            {view === "seller" && request.status === "pending" && (
              <div className={styles.actions}>
                <FlairButton type="button" className={styles.actionBtn} disabled={busyId === request.id} onClick={() => respond(request, "accept")}>
                  {t("orders.accept")}
                </FlairButton>

                <FlairButton type="button" className={styles.actionBtn} disabled={busyId === request.id} onClick={() => respond(request, "reject")}>
                  {t("orders.reject")}
                </FlairButton>
              </div>
            )}

            {buyerDecides && (
              <div className={styles.actions}>
                <FlairButton type="button" className={styles.actionBtn} disabled={busyId === request.id || request.shippingStatus !== "SHIPPED"} onClick={() => confirmDelivery(request)}>
                  {t("orders.delivered")}
                </FlairButton>

                <FlairButton type="button" className={styles.actionBtn} disabled={busyId === request.id} onClick={() => toggleReport(request.id)}>
                  {t("orders.notReceived")}
                </FlairButton>
              </div>
            )}

            {reportingId === request.id && (
              <div className={styles.reportForm}>
                <label htmlFor={`reason-${request.id}`}>{t("orders.notReceivedReason")}</label>
                <textarea id={`reason-${request.id}`} value={reason} maxLength={2000} placeholder={t("orders.notReceivedPlaceholder")} onChange={(event) => setReason(event.target.value)} />
                <div className={styles.actions}>
                  <FlairButton type="button" className={styles.actionBtn} disabled={busyId === request.id || !reason.trim()} onClick={() => submitNotReceived(request)}>
                    {t("orders.notReceivedSubmit")}
                  </FlairButton>
                  <FlairButton type="button" className={styles.actionBtn} onClick={() => setReportingId("")}>
                    {t("orders.notReceivedCancel")}
                  </FlairButton>
                </div>
              </div>
            )}

            {view === "buyer" && request.orderId && (
              <div className={styles.actions}>
                <Link href={`/dashboard/chats/${request.orderId}`} className={styles.chatLink}>
                  {t("orders.openChat")}
                </Link>
                <OrderSupportButton orderId={request.orderId} />
              </div>
            )}

            {notice.id === request.id && (
              <p className={styles.notice}>
                {t(notice.key)}
                {notice.ticketId && (
                  <>
                    {" "}
                    <Link href={`/dashboard/support/${notice.ticketId}`}>{t("support.title")}</Link>
                  </>
                )}
              </p>
            )}

            {failure.id === request.id && (
              <p className={styles.error}>{failure.message || t(`orders.err.${failure.code}`)}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
