'use client';

import { useParams } from 'next/navigation';
import ChatsClient from '@/components/chat/ChatsClient';

export default function OrderChatPage() {
  const { orderId } = useParams();
  return (
    <main className="dash dash-chat">
      <ChatsClient initialOrderId={orderId} />
    </main>
  );
}
