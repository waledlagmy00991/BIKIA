"use client";

import { usePreferences } from "@/components/providers/PreferencesProvider";
import SupportChatWidget from "@/components/support/SupportChatWidget";

export default function OrderSupportButton({ orderId }) {
  const { t } = usePreferences();

  if (!orderId) return null;

  return <SupportChatWidget orderId={orderId} label={t("orders.contactSupport")} />;
}
