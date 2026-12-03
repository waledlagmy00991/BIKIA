import { get, post } from './client';

export function getMyProfileSummary() {
  return get('/users/me/profile-summary');
}

export function getPublicProfile(userId) {
  return get(`/users/${userId}/profile`);
}

export function getCompanyProfile(companyId) {
  return get(`/users/companies/${companyId}`, { auth: false });
}

export function sendTeamContactEmail(payload) {
  return post('/users/team/contact', payload, { auth: false });
}
