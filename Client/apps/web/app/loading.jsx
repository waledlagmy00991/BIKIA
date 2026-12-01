import Loader from '@bikia/ui/Loader';
import { getT } from '@/lib/i18n/server';
import styles from './loading.module.css';

export default async function Loading() {
  const t = await getT();
  return (
    <div className={styles.screen} role="status" aria-label={t('common.loading')}>
      <Loader size="2px" />
      <span className={styles.label}>{t('common.loading')}</span>
    </div>
  );
}
