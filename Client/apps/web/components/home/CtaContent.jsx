'use client';

import { useEffect, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { getAccessToken } from '@/api/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import HomeIcon from './HomeIcons';
import styles from './HomeSections.module.css';

export default function CtaContent() {
  const { t } = usePreferences();
  const [member, setMember] = useState(false);

  useEffect(() => {
    setMember(Boolean(getAccessToken()));
  }, []);

  return (
    <>
      <p>{t(member ? 'h.cta.textMember' : 'h.cta.text')}</p>
      <div className={styles.ctaActions}>
        {member ? (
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
    </>
  );
}
