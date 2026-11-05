import { redirect } from 'next/navigation';
import LoginExperience from '@/components/auth/LoginExperience';
import { getSession } from '@/lib/auth/server/guard';
import { getT } from '@/lib/i18n/server';

// Rendered per request: depends on the session cookie.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('login.docTitle') };
}

export default async function Page() {
  // A valid session (e.g. a refresh while the sign-in was redirecting) skips the form.
  // An invalid, expired or unreadable cookie counts as signed out.
  let session = null;
  try { session = await getSession(); } catch { session = null; }
  if (session) redirect('/dashboard');
  return <LoginExperience />;
}
