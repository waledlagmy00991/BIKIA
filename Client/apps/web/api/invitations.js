import { post } from './client';

export function sendInvitation(data) {
  return post('/invitations/', data);
}

export function resendInvitation(data) {
  return post('/invitations/resend', data);
}

export function acceptInvitation(token) {
  return post(`/invitations/accept?token=${encodeURIComponent(token)}`, undefined, { auth: false });
}

export function completeInvitation(data) {
  return post('/invitations/complete', data, { auth: false });
}
