import { redirect } from 'next/navigation';
import LoginExperience from '@/components/auth/LoginExperience';
import { getSession } from '@/lib/auth/server/guard';
import { getT } from '@/lib/i18n/server';

// Depends on the visitor's session cookie, so it is rendered per request (like the Dashboard).
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('login.docTitle') };
}

export default async function Page() {
  // A valid session already exists (for example the page was refreshed while the sign-in was
  // redirecting to the Dashboard): continue to the Dashboard instead of showing the form again.
  // An invalid, expired or unreadable cookie counts as signed out, so the form still appears.
  let session = null;
  try { session = await getSession(); } catch { session = null; }
  if (session) redirect('/dashboard');
  return <LoginExperience />;
}
