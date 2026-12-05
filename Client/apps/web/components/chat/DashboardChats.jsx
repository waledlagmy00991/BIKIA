"use client";

import { useState } from "react";
import ChatListClient from "./ChatListClient";
import OrderChatClient from "./OrderChatClient";

export default function DashboardChats() {
  const [orderId, setOrderId] = useState(null);

  if (orderId) {
    return <OrderChatClient orderId={orderId} onBack={() => setOrderId(null)} />;
  }
  return <ChatListClient onSelect={setOrderId} />;
}
