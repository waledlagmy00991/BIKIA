const ALL_ROLES = [
  'SELLER',
  'BUYER',
  'SELLER_BUYER',
  'OWNER',
  'OWNER_COMPANY',
  'COMPANY_OWNER',
  'ADMIN',
  'ADMIN_COMPANY',
  'COMPANY_ADMIN',
  'SITE_ADMIN',
  'ADMIN_WEBSITE',
  'PLATFORM_ADMIN',
  'SUPPORT',
  'SUPPORT_TEAM',
  'DRIVER',
];

const PLATFORM_ROLES = ['SITE_ADMIN', 'ADMIN_WEBSITE', 'PLATFORM_ADMIN', 'SUPPORT', 'SUPPORT_TEAM'];

const COMPANY_ROLES = ['OWNER', 'OWNER_COMPANY', 'COMPANY_OWNER', 'ADMIN', 'ADMIN_COMPANY', 'COMPANY_ADMIN'];

const SELLER_ROLES = ['SELLER', 'SELLER_BUYER', ...COMPANY_ROLES];

const BUYER_ROLES = ['BUYER', 'SELLER_BUYER', ...COMPANY_ROLES];
const BUYER_MENU_ROLES = [...BUYER_ROLES, 'DRIVER'];

const SUPPORT_MENU_ROLES = ['SUPPORT', 'SUPPORT_TEAM'];

function section(id, labelKey, icon, roles) {
  return { id, labelKey, icon, roles, abilities: [] };
}

const DASHBOARD_GROUPS = [
  {
    id: 'main',
    labelKey: 'dash.group.main',
    sections: [
      section('overview', 'bd.nav.home', 'overview', ALL_ROLES),
      section('orders', 'bd.nav.orders', 'orders', ALL_ROLES),
      section('favourites', 'bd.nav.favorites', 'favourites', ALL_ROLES),
      section('addresses', 'bd.nav.addresses', 'addresses', ALL_ROLES),
      section('delivery', 'bd.nav.delivery', 'delivery', ALL_ROLES),
      section('listings', 'dash.nav.listings', 'listings', SELLER_ROLES),
      section('auctions', 'dash.nav.auctions', 'auctions', SELLER_ROLES),
      section('sales', 'dash.nav.sales', 'sales', [...SELLER_ROLES, ...PLATFORM_ROLES]),
    ],
  },
  {
    id: 'support',
    labelKey: 'sup.group.support',
    sections: [
      section('overview', 'bd.nav.home', 'overview', SUPPORT_MENU_ROLES),
      section('tickets', 'sup.nav.tickets', 'tickets', SUPPORT_MENU_ROLES),
      section('interests', 'sup.nav.interests', 'interests', SUPPORT_MENU_ROLES),
      section('mgmtUsers', 'sup.nav.mgmtUsers', 'users', SUPPORT_MENU_ROLES),
      section('mgmtCompanies', 'sup.nav.mgmtCompanies', 'companies', SUPPORT_MENU_ROLES),
      section('mgmtListings', 'sup.nav.mgmtListings', 'listings', SUPPORT_MENU_ROLES),
      section('mgmtOrders', 'sup.nav.mgmtOrders', 'orders', SUPPORT_MENU_ROLES),
      section('mgmtAuctions', 'sup.nav.mgmtAuctions', 'auctions', SUPPORT_MENU_ROLES),
      section('mgmtRequests', 'sup.nav.mgmtRequests', 'requests', SUPPORT_MENU_ROLES),
      section('mgmtVerification', 'sup.nav.mgmtVerification', 'verification', SUPPORT_MENU_ROLES),
      section('messages', 'bd.nav.chat', 'messages', SUPPORT_MENU_ROLES),
      section('notifications', 'bd.nav.notifications', 'notifications', SUPPORT_MENU_ROLES),
      section('profile', 'dash.nav.profile', 'profile', SUPPORT_MENU_ROLES),
      section('settings', 'dash.nav.settings', 'settings', SUPPORT_MENU_ROLES),
    ],
  },
  {
    id: 'account',
    labelKey: 'dash.group.account',
    sections: [
      section('messages', 'bd.nav.chat', 'messages', ALL_ROLES),
      section('notifications', 'bd.nav.notifications', 'notifications', ALL_ROLES),
      section('permissions', 'dash.nav.permissions', 'permissions', COMPANY_ROLES),
      section('settings', 'bd.nav.settings', 'settings', ALL_ROLES),
      section('wallet', 'dash.nav.wallet', 'wallet', BUYER_MENU_ROLES),
    ],
  },
];

function normalizeRoles(role) {
  const roles = Array.isArray(role) ? role : [role];
  const result = [];

  for (const item of roles) {
    const name = String(item ?? '')
      .trim()
      .toUpperCase();

    if (name) result.push(name);
  }

  return result;
}

export function visibleDashboardGroups(role) {
  const userRoles = normalizeRoles(role);

  return DASHBOARD_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((section) => section.roles.some((item) => userRoles.includes(item))),
  })).filter((group) => group.sections.length > 0);
}

export function findDashboardSection(sectionId) {
  return DASHBOARD_GROUPS.flatMap((group) => group.sections).find((section) => section.id === sectionId);
}

export { DASHBOARD_GROUPS };
