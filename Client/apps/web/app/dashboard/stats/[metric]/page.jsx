'use client';

import { useParams } from 'next/navigation';
import StatDetailsClient from '@/components/dashboard/StatDetailsClient';

export default function DashboardStatPage() {
  const { metric } = useParams();
  return <StatDetailsClient metric={metric} />;
}
