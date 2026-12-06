import ChatsClient from "@/components/chat/ChatsClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { getT } = await import("@/lib/i18n/server");
  const t = await getT();
  return { title: t("chat.title") };
}

export default async function OrderChatPage({ params }) {
  const { orderId } = await params;
  return (
    <main className="dash dash-chat">
      <ChatsClient initialOrderId={orderId} />
    </main>
  );
}
