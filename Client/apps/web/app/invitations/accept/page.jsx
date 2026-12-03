import { Suspense } from 'react';
import { getT } from '@/lib/i18n/server';
import InvitationAcceptClient from '@/components/invitations/InvitationAcceptClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('inv.title') };
}

export default function AcceptInvitationPage() {
  return (
    <Suspense>
      <InvitationAcceptClient />
    </Suspense>
  );
}
