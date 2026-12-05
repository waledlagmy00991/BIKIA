import { getT } from "@/lib/i18n/server";
import SupportTicketClient from "@/components/support/SupportTicketClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("support.title") };
}

export default async function SupportTicketPage({ params }) {
  const t = await getT();
  const { ticketId } = await params;
  return (
    <main className="dash">
      <h1>{t("support.title")}</h1>
      <p className="dash-sub">{t("support.sub")}</p>
      <SupportTicketClient ticketId={ticketId} />
    </main>
  );
}
