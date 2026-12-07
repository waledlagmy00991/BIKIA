import HomeFooter from '@/components/home/HomeFooter';
import TermsPage from '@/components/terms/TermsPage';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return {
    title: `${t('terms.pageTitle')} | BIKIA`,
    description: t('terms.metaDescription'),
  };
}

export default function Page() {
  return (
    <>
      <TermsPage />
      <HomeFooter />
    </>
  );
}
