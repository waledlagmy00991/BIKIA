import HomeFooter from '@/components/home/HomeFooter';
import PrivacyPage from '@/components/privacy/PrivacyPage';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return {
    title: `${t('privacy.pageTitle')} | BIKIA`,
    description: t('privacy.metaDescription'),
  };
}

export default function Page() {
  return (
    <>
      <PrivacyPage />
      <HomeFooter />
    </>
  );
}
