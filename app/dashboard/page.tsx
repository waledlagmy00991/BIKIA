import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth/session';
import FlairButton from '@/components/ui/FlairButton';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const session = verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect('/');
  return (
    <main className="dash">
      <header><strong>Waste to Value</strong>
        <form action="/api/auth/logout" method="post"><FlairButton type="submit">Sign out</FlairButton></form>
      </header>
      <h1>Dashboard</h1>
      <p className="dash-sub">Placeholder for the authenticated application.</p>
      <div className="dash-grid">
        {['Active listings', 'Open trades', 'Tonnes diverted'].map((t) => <div key={t}><span>{t}</span><b>—</b></div>)}
      </div>
    </main>
  );
}
