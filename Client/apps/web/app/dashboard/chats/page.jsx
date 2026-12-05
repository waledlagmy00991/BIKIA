import { getT } from "@/lib/i18n/server";
import ChatListClient from "@/components/chat/ChatListClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("chat.title") };
}

export default async function ChatsPage() {
  const t = await getT();
  return (
    <main className="dash">
      <h1>{t("chat.title")}</h1>
      <p className="dash-sub">{t("chat.sub")}</p>
      <ChatListClient />
    </main>
  );
}
