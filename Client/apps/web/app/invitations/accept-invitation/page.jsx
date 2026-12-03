import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AcceptInvitationAliasPage({ searchParams }) {
  const params = await searchParams;
  const token = typeof params?.token === 'string' ? params.token : '';
  const target = token
    ? `/invitations/accept?token=${encodeURIComponent(token)}`
    : '/invitations/accept';
  redirect(target);
}
