import CompanyProfileClient from '@/components/profile/CompanyProfileClient';

export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { id } = await params;
  return <CompanyProfileClient companyId={id} />;
}
