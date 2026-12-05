import { get, post } from './client';

export function listMyTickets() {
  return get('/support/tickets');
}

export function createTicket({ subject, description, orderId }) {
  return post('/support/tickets', {
    subject,
    description,
    ...(orderId ? { orderId } : {}),
  });
}

export function getTicket(ticketId) {
  return get(`/support/tickets/${encodeURIComponent(ticketId)}`);
}

export function replyToTicket(ticketId, message) {
  return post(`/support/tickets/${encodeURIComponent(ticketId)}/messages`, { message });
}
