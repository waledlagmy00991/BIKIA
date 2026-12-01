import AuctionWizard from '@/components/marketplace/auctions/create/AuctionWizard';
import RequireAuth from '@/components/auth/RequireAuth';
import { getT } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('auc.form.docTitle') };
}

export default function Page() {
  return (
    <RequireAuth next="/auctions/new">
      <AuctionWizard />
    </RequireAuth>
  );
}
