import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server/guard';
import FlairButton from '@/components/ui/FlairButton';

// Always render per request: what this page shows depends on the visitor's session cookie.
export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  // The session is checked on the server, so nobody without a valid signed cookie ever receives this page.
  const session = await getSession();
  if (!session) redirect('/login');

  return (
    <main className="dash">
      <header>
        <strong>Waste to Value</strong>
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
