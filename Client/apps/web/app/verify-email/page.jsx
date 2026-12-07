'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { verifyEmail } from '@/api/auth';
import { setAccessToken } from '@/api/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import '@/components/auth/auth.css';

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = usePreferences();
  const [state, setState] = useState('loading');

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      setState('invalid');
      return;
    }
    let alive = true;
    verifyEmail(token)
      .then((payload) => {
        const accessToken = payload?.accessToken ?? payload?.data?.accessToken;
        if (!alive) return;
        if (typeof accessToken === 'string' && accessToken) {
          setAccessToken(accessToken);
          setState('done');
          router.replace('/dashboard');
        } else {
          setState('invalid');
        }
      })
      .catch(() => alive && setState('invalid'));
    return () => {
      alive = false;
    };
  }, [params, router]);

  return (
    <main className="stage">
      <div className="login-card">
        <div className="login-inner">
          <section className="hero hero-static">
            {state === 'loading' && <p>{t('auth.verifying')}</p>}
            {state === 'done' && <p>{t('auth.verified')}</p>}
            {state === 'invalid' && (
              <>
                <p>{t('auth.verifyFailed')}</p>
                <p>
                  <Link href="/login">{t('auth.signIn')}</Link>
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}
