import { getT } from "@/lib/i18n/server";
import SupportListClient from "@/components/support/SupportListClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("support.title") };
}

export default async function SupportPage() {
  const t = await getT();
  return (
    <main className="dash">
      <h1>{t("support.title")}</h1>
      <p className="dash-sub">{t("support.sub")}</p>
      <SupportListClient />
    </main>
  );
}
