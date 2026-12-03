import { ROLES } from './roles';

export const ABILITIES = {
  BUY: 'buy',
  SELL: 'sell',
  MANAGE_PLATFORM: 'managePlatform',
  MANAGE_COMPANY: 'manageCompany',
  MANAGE_COMPANY_TEAM: 'manageCompanyTeam',
  SUPPORT_REQUESTS: 'supportRequests',
};

const ROLE_ABILITIES = {
  [ROLES.BUYER]: [ABILITIES.BUY],
  [ROLES.SELLER]: [ABILITIES.SELL],
  [ROLES.PLATFORM_ADMIN]: [ABILITIES.MANAGE_PLATFORM],
  [ROLES.COMPANY_OWNER]: [ABILITIES.BUY, ABILITIES.SELL, ABILITIES.MANAGE_COMPANY, ABILITIES.MANAGE_COMPANY_TEAM],
  [ROLES.COMPANY_ADMIN]: [ABILITIES.BUY, ABILITIES.SELL, ABILITIES.MANAGE_COMPANY],
  [ROLES.SUPPORT]: [ABILITIES.SUPPORT_REQUESTS],
};

const toList = (roles) => (Array.isArray(roles) ? roles : roles ? [roles] : []);

export function abilitiesFor(roles) {
  const abilities = new Set();
  for (const role of toList(roles)) {
    for (const ability of ROLE_ABILITIES[role] ?? []) abilities.add(ability);
  }
  return abilities;
}

export function can(roles, ability) {
  return abilitiesFor(roles).has(ability);
}

export const canBuy = (roles) => can(roles, ABILITIES.BUY);
export const canSell = (roles) => can(roles, ABILITIES.SELL);
export const canManagePlatform = (roles) => can(roles, ABILITIES.MANAGE_PLATFORM);
export const canManageCompany = (roles) => can(roles, ABILITIES.MANAGE_COMPANY);
export const canManageCompanyTeam = (roles) => can(roles, ABILITIES.MANAGE_COMPANY_TEAM);
export const canSupport = (roles) => can(roles, ABILITIES.SUPPORT_REQUESTS);
