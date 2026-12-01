import LoginExperience from '@/components/auth/LoginExperience';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('register.docTitle') };
}

export default function Page() {
  return <LoginExperience initialView="register" />;
}
