import { getT } from "@/lib/i18n/server";
import OrderChatClient from "@/components/chat/OrderChatClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("chat.title") };
}

export default async function OrderChatPage({ params }) {
  const t = await getT();
  const { orderId } = await params;
  return (
    <main className="dash">
      <h1>{t("chat.title")}</h1>
      <p className="dash-sub">{t("chat.sub")}</p>
      <OrderChatClient orderId={orderId} />
    </main>
  );
}
