import LoginExperience from '@/components/auth/LoginExperience';
import { getT } from '@/lib/i18n/server';

// no-referrer: the reset token never leaks to third-party sites;
// noindex/nofollow: keep the page out of search results
export async function generateMetadata() {
  const t = await getT();
  return { title: t('reset.docTitle'), referrer: 'no-referrer', robots: { index: false, follow: false } };
}

export default function Page() { return <LoginExperience initialView="reset" />; }
