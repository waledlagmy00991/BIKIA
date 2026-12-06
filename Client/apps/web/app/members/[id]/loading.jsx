import { getT } from '@/lib/i18n/server';
import { ProfileSkeleton } from '@/components/shared/Skeletons';

export default async function Loading() {
  const t = await getT();
  return (
    <main role="status" aria-label={t('common.loading')}>
      <ProfileSkeleton />
    </main>
  );
}
