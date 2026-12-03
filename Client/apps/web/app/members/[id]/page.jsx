import MemberProfileClient from '@/components/profile/MemberProfileClient';

export default async function MemberProfilePage({ params }) {
  const { id } = await params;
  return <MemberProfileClient userId={id} />;
}
