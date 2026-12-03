import { post } from './client';

export function sendInvitation(data) {
  return post('/invitations/', data);
}

export function resendInvitation(data) {
  return post('/invitations/resend', data);
}

export function acceptInvitation(token) {
  return post(`/api/invitations/accept?token=${encodeURIComponent(token)}`, undefined, { auth: false });
}

export function completeInvitation(data) {
  return post('/api/invitations/complete', data, { auth: false });
}
