import LoginExperience from '@/components/auth/LoginExperience';

// no-referrer: prevents the reset token from being leaked to third-party sites
// noindex,nofollow: prevents search engines from indexing this page or following links on it
export const metadata = { title: 'Reset password · Bikia', referrer: 'no-referrer', robots: { index: false, follow: false } };
export default function Page() { return <LoginExperience initialView="reset" />; }
