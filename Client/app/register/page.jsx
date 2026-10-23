
import LoginExperience from '@/components/login/LoginExperience';

export const metadata = { title: 'Create account · Bikia' };
// On wide WebGL screens this is the container's long side; elsewhere LoginExperience renders the same flat page as before.
export default function Page() { return <LoginExperience initialView="register" />; }
