import '../Header/Header.css';

const ROLE_LABEL_KEYS = {
  SELLER: 'dash.permissions.seller',
  BUYER: 'dash.permissions.buyer',
  SELLER_BUYER: 'dash.role.sellerBuyer',
  COMPANY_OWNER: 'dash.permissions.owner',
  OWNER_COMPANY: 'dash.permissions.owner',
  OWNER: 'dash.permissions.owner',
  COMPANY_ADMIN: 'dash.permissions.admin',
  ADMIN_COMPANY: 'dash.permissions.admin',
  ADMIN_WEBSITE: 'dash.permissions.admin',
  PLATFORM_ADMIN: 'dash.permissions.admin',
  ADMIN: 'dash.permissions.admin',
  SUPPORT: 'dash.permissions.admin',
  SUPPORT_TEAM: 'dash.permissions.admin',
  DRIVER: 'dash.role.driver',
};

const ROLE_ALIASES = {
  OWNER: 'COMPANY_OWNER',
  OWNER_COMPANY: 'COMPANY_OWNER',
  ADMIN: 'COMPANY_ADMIN',
  ADMIN_COMPANY: 'COMPANY_ADMIN',
  SITE_ADMIN: 'ADMIN_WEBSITE',
  SUPPORT_TEAM: 'SUPPORT',
};

const ROLE_PRIORITY = ['OWNER', 'ADMIN', 'SITE_ADMIN', 'SUPPORT_TEAM', 'SELLER', 'BUYER'];

export function primaryRole(roles) {
  const names = (Array.isArray(roles) ? roles : [])
    .map((item) => String(item ?? '').toUpperCase())
    .filter(Boolean);
  if (names.includes('SELLER') && names.includes('BUYER')) return 'SELLER_BUYER';
  return ROLE_PRIORITY.find((item) => names.includes(item)) ?? '';
}

export function roleKey(role) {
  const value = String(role ?? '').trim().toUpperCase();
  return ROLE_ALIASES[value] ?? value;
}

export function roleText(t, role, fallback = '') {
  const key = ROLE_LABEL_KEYS[roleKey(role)];
  if (key) return t(key);
  return String(role ?? fallback ?? '');
}

export default function RoleBadge({ t, role, fallback = '' }) {
  const text = roleText(t, role, fallback);
  if (!text) return null;
  return <span className="role-badge" data-role={roleKey(role)}>{text}</span>;
}
