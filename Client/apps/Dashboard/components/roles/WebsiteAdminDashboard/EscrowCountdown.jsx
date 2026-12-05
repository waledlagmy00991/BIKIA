"use client";

import { useEffect, useState } from "react";

const SHIPPED_STATES = ["SHIPPED", "DELIVERED"];

export default function EscrowCountdown({ order }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  if (order.status !== "ESCROW") return <span>—</span>;
  if (!SHIPPED_STATES.includes(order.shippingStatus)) {
    return <span className="wad-note">Waiting for shipment</span>;
  }
  if (!order.escrowReleaseAt) return <span>—</span>;

  const remaining = Date.parse(order.escrowReleaseAt) - Date.now();
  if (remaining <= 0) return <strong>Releasing…</strong>;

  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return (
    <span>
      {days}d {hours}h {minutes}m
    </span>
  );
}
