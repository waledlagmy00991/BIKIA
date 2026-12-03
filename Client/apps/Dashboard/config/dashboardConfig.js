import { DASHBOARD_GROUPS, findDashboardSection, visibleDashboardGroups } from './sidebarConfig';

export function sectionEmptyMessage(sectionId, t) {
  if (sectionId === 'listings' || sectionId === 'auctions') return t('dash.seller.noItems');
  if (sectionId === 'sales') return t('dash.sales.emptyText');
  return t('dash.common.noData');
}

export function sectionHasItemActions(sectionId) {
  return sectionId === 'listings' || sectionId === 'auctions';
}

export { DASHBOARD_GROUPS, findDashboardSection, visibleDashboardGroups };
