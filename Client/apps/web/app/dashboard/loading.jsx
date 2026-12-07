import { DashboardOverviewSkeleton } from '@/components/dashboard/DashboardSkeletons';

export default function Loading() {
  return (
    <main className="dash" role="status" aria-label="Loading">
      <DashboardOverviewSkeleton />
    </main>
  );
}
