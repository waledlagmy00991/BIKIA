import TrackClient from "@/components/track/TrackClient";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { getT } = await import("@/lib/i18n/server");
  const t = await getT();
  return { title: t("track.title") };
}

export default async function TrackPage({ params }) {
  const { token } = await params;
  return <TrackClient token={token} />;
}
