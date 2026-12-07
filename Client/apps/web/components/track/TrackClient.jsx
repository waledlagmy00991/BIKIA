"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { trackShipment } from "@/api/shipping";
import BikiaLogo from "@/components/brand/BikiaLogo";
import styles from "./track.module.css";

const POLL_MS = 20000;

const STEPS = [
  { key: "confirmed", statuses: ["NOT_STARTED", "PROCESSING", "SHIPPED", "DELIVERED"] },
  { key: "preparing", statuses: ["PROCESSING", "SHIPPED", "DELIVERED"] },
  { key: "shipped", statuses: ["SHIPPED", "DELIVERED"] },
  { key: "delivered", statuses: ["DELIVERED"] },
];

const STEP_TIME = {
  confirmed: (d) => d.paidAt ?? d.createdAt,
  preparing: () => null,
  shipped: (d) => d.shippedAt,
  delivered: (d) => d.deliveredAt,
};

function stepIndex(shippingStatus) {
  const idx = STEPS.findIndex((step) => step.statuses.includes(shippingStatus));
  return idx === -1 ? 0 : idx;
}

function formatDate(value, lang) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function TruckIcon() {
  return (
    <svg viewBox="0 0 64 40" width="64" height="40" fill="none" aria-hidden="true">
      <path d="M4 12h30v18H4z" fill="currentColor" opacity="0.9" />
      <path d="M34 18h10l8 6v6h-18z" fill="currentColor" />
      <circle cx="14" cy="32" r="4.5" fill="#0f172a" />
      <circle cx="14" cy="32" r="1.8" fill="#94a3b8" />
      <circle cx="44" cy="32" r="4.5" fill="#0f172a" />
      <circle cx="44" cy="32" r="1.8" fill="#94a3b8" />
      <path d="M8 15h22M8 20h22M8 25h14" stroke="#fff" strokeWidth="2" opacity="0.55" strokeLinecap="round" />
    </svg>
  );
}

function PinIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

export default function TrackClient({ token }) {
  const { t, lang, dir } = usePreferences();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const res = await trackShipment(token);
      setData(res?.data ?? null);
      setError("");
    } catch (err) {
      if (!silent) setError(err?.data?.message || err?.message || t("track.error"));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const copyTracking = async () => {
    const value = data?.trackingNumber;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  if (loading && !data) {
    return (
      <div className={styles.page} dir={dir}>
        <div className={styles.loader} aria-label={t("track.loading")}>
          <span className={styles.loaderTruck}><TruckIcon /></span>
          <p>{t("track.loading")}</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={styles.page} dir={dir}>
        <header className={styles.topbar}>
          <Link href="/" className={styles.logo}><BikiaLogo /></Link>
        </header>
        <main className={styles.center}>
          <div className={styles.card}>
            <h1>{t("track.notFoundTitle")}</h1>
            <p>{error || t("track.notFoundDesc")}</p>
            <Link href="/" className={styles.btn}>{t("track.backHome")}</Link>
          </div>
        </main>
      </div>
    );
  }

  const active = stepIndex(data.shippingStatus);
  const delivered = data.shippingStatus === "DELIVERED";
  const routeFrom = [data.origin?.governorate, data.origin?.city].filter(Boolean).join(", ");
  const routeTo = [data.destination?.city, data.destination?.country].filter(Boolean).join(", ");

  return (
    <div className={styles.page} dir={dir}>
      <header className={styles.topbar}>
        <Link href="/" className={styles.logo}><BikiaLogo /></Link>
        <span className={styles.badge}>{t("track.badge")}</span>
      </header>

      <main className={styles.wrap}>
        <section className={styles.hero} data-delivered={delivered || undefined}>
          <div className={styles.route}>
            <div className={styles.pin}><PinIcon filled /></div>
            <div className={styles.road}>
              <span className={styles.roadLine} />
              <span className={styles.truck} style={{ animationPlayState: delivered ? "paused" : "running" }}>
                <TruckIcon />
              </span>
            </div>
            <div className={`${styles.pin} ${styles.pinEnd}`}><PinIcon filled={delivered} /></div>
          </div>
          <div className={styles.routeLabels}>
            <span>{routeFrom || t("track.origin")}</span>
            <span>{routeTo || t("track.destination")}</span>
          </div>
          <h1 className={styles.itemTitle}>{data.item?.title}</h1>
          <p className={styles.statusLine}>
            {t(`track.status.${data.shippingStatus}`)}
          </p>
        </section>

        <section className={styles.steps}>
          {STEPS.map((step, i) => {
            const done = i < active || delivered;
            const current = i === active && !delivered;
            const time = formatDate(STEP_TIME[step.key](data), lang);
            return (
              <div key={step.key} className={styles.step} data-done={done || undefined} data-current={current || undefined}>
                <span className={styles.dot}>{done ? "✓" : i + 1}</span>
                <div className={styles.stepText}>
                  <b>{t(`track.step.${step.key}`)}</b>
                  {time && <small>{time}</small>}
                </div>
                {i < STEPS.length - 1 && <span className={styles.connector} data-done={done || undefined} />}
              </div>
            );
          })}
        </section>

        <section className={styles.grid}>
          <div className={styles.card}>
            <h2>{t("track.carrier")}</h2>
            <p className={styles.big}>{data.shippingCarrier || t("track.platformCarrier")}</p>
            {data.trackingNumber && (
              <button type="button" className={styles.trackingBtn} onClick={copyTracking} dir="ltr">
                {data.trackingNumber}
                <span>{copied ? t("track.copied") : t("track.copy")}</span>
              </button>
            )}
            {data.trackingUrl && (
              <a className={styles.link} href={data.trackingUrl} target="_blank" rel="noreferrer">
                {t("track.openTracking")}
              </a>
            )}
          </div>

          <div className={styles.card}>
            <h2>{t("track.details")}</h2>
            <dl className={styles.facts}>
              <div><dt>{t("track.qty")}</dt><dd>{data.quantity} {data.unit}</dd></div>
              {Number(data.shippingFee) > 0 && (
                <div><dt>{t("track.shippingFee")}</dt><dd>{data.shippingFee} BAME</dd></div>
              )}
              <div><dt>{t("track.total")}</dt><dd>{data.amount} BAME</dd></div>
            </dl>
          </div>
        </section>
      </main>
    </div>
  );
}
