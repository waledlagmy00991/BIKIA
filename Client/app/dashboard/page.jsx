import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server/guard';
import { getT } from '@/lib/i18n/server';

// Rendered per request: what it shows depends on the session cookie.
export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  // Checked on the server: no valid session, no page.
  const session = await getSession();
  if (!session) redirect('/login');

  const t = await getT();
  return (
    <main className="dash">
      <h1>{t('dash.title')}</h1>
      <p className="dash-sub">{t('dash.sub')}</p>
      <div className="dash-grid">
        {['dash.t1', 'dash.t2', 'dash.t3'].map((k) => <div key={k}><span>{t(k)}</span><b>—</b></div>)}
      </div>
    </main>
  );
}
