import { get } from './client';

export function getPublicProfile(userId) {
  return get(`/users/${userId}/profile`);
}

export function getCompanyProfile(companyId) {
  return get(`/users/companies/${companyId}`, { auth: false });
}
