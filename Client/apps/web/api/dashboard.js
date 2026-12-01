import { get } from './client';

export function getDashboardStats() {
  return get('/api/dashboard/stats');
}
