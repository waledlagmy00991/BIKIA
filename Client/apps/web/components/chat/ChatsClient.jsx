"use client";

import { useState } from "react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import ChatListClient from "./ChatListClient";
import OrderChatClient from "./OrderChatClient";
import styles from "./chat.module.css";

export default function ChatsClient({ initialOrderId = null }) {
  const { t } = usePreferences();
  const [orderId, setOrderId] = useState(initialOrderId);
  const chatOpen = Boolean(orderId);

  return (
    <div className={`${styles.waApp} ${chatOpen ? styles.waAppChatOpen : ""}`}>
      <aside className={styles.waAppList}>
        <ChatListClient embedded onSelect={setOrderId} activeOrderId={orderId} />
      </aside>
      <section className={styles.waAppChat}>
        {orderId ? (
          <OrderChatClient orderId={orderId} onBack={() => setOrderId(null)} fillViewport />
        ) : (
          <div className={styles.waAppEmpty}>
            <span>{t("chat.selectHint")}</span>
          </div>
        )}
      </section>
    </div>
  );
}
