'use client';

import { useEffect, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { ensureAccessToken, getAccessToken } from '@/api/client';
import { getSession } from '@/api/auth';
import { getSessionUser } from '@/lib/auth/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import HomeIcon from './HomeIcons';
import styles from './HomeSections.module.css';

export default function CtaContent() {
  const { t } = usePreferences();
  const [account, setAccount] = useState({ status: 'checking', isBuyer: false });

  useEffect(() => {
    let alive = true;
    const syncAccount = async () => {
      const token = (await ensureAccessToken()) || getAccessToken();
      if (!token) {
        if (alive) setAccount({ status: 'guest', isBuyer: false });
        return;
      }

      const currentUser = getSessionUser();
      const jwtRoles = Array.isArray(currentUser?.roles) ? currentUser.roles : [];
      let roles = jwtRoles.map((role) => String(role).toUpperCase());
      try {
        const response = await getSession();
        const user = response?.data?.user ?? response?.data;
        if (Array.isArray(user?.roles) && user.roles.length) {
          roles = user.roles.map((role) => String(role?.name ?? role).toUpperCase());
        }
      } catch {}
      if (!alive) return;
      const isBuyer = roles.includes('BUYER') && !roles.some((role) => ['OWNER', 'ADMIN'].includes(role));
      setAccount({ status: 'member', isBuyer });
    };
    syncAccount();
    window.addEventListener('bikia-auth-change', syncAccount);
    window.addEventListener('storage', syncAccount);
    return () => {
      alive = false;
      window.removeEventListener('bikia-auth-change', syncAccount);
      window.removeEventListener('storage', syncAccount);
    };
  }, []);

  const buyer = account.status === 'member' && account.isBuyer;
  const member = account.status === 'member';

  return (
    <>
      {account.status !== 'checking' && <>
        <p>{t(buyer ? 'h.cta.textBuyer' : member ? 'h.cta.textMember' : 'h.cta.text')}</p>
        <div className={styles.ctaActions}>
          {buyer ? (
            <>
              <FlairButton href="/listings" className={styles.btnLime}>
                {t('h.cta.discoverListings')}
                <HomeIcon name="arrow" size={18} className={styles.flip} />
              </FlairButton>
              <FlairButton href="/auctions" className={styles.btnGhost}>
                {t('h.cta.discoverAuctions')}
              </FlairButton>
            </>
          ) : member ? (
            <>
              <FlairButton href="/listings/new" className={styles.btnLime}>
                {t('listings.create')}
                <HomeIcon name="arrow" size={18} className={styles.flip} />
              </FlairButton>
              <FlairButton href="/auctions/new" className={styles.btnGhost}>
                {t('auc.create')}
              </FlairButton>
            </>
          ) : (
            <>
              <FlairButton href="/register" className={styles.btnLime}>
                {t('h.cta.primary')}
                <HomeIcon name="arrow" size={18} className={styles.flip} />
              </FlairButton>
              <FlairButton href="/listings" className={styles.btnGhost}>
                {t('h.cta.secondary')}
              </FlairButton>
            </>
          )}
        </div>
      </>}
    </>
  );
}
