export const ROLES = {
  BUYER: 'BUYER',
  SELLER: 'SELLER',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  COMPANY_OWNER: 'COMPANY_OWNER',
  COMPANY_ADMIN: 'COMPANY_ADMIN',
  SUPPORT: 'SUPPORT',
};

export const ROLE_LIST = Object.values(ROLES);
export const isPlatformStaff = (role) => role === ROLES.PLATFORM_ADMIN || role === ROLES.SUPPORT;
