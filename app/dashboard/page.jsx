import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server/guard';
import { getT } from '@/lib/i18n/server';

// Always render per request: what this page shows depends on the visitor's session cookie.
export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  // The session is checked on the server, so nobody without a valid signed cookie ever receives this page.
  const session = await getSession();
  if (!session) redirect('/login');

  const t = await getT();
  // The brand and Sign out button that used to be in this page's header now live in the site-wide navbar.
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
