import { getT } from "@/lib/i18n/server";
import PreviewListingDetail from "@/components/dashboard/PreviewListingDetail";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("sup.nav.previews") };
}

export default async function PreviewListingPage({ params }) {
  const { listingId } = await params;
  return (
    <main className="dash" style={{ paddingTop: 'calc(72px + 24px)' }}>
      <PreviewListingDetail listingId={listingId} />
    </main>
  );
}
