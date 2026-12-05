import { get, patch, post } from './client';

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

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

export function listSupportTickets({ status, assigneeId, page = 1, limit = 20 } = {}) {
  return get(`/api/support/tickets/manage${qs({ status, assigneeId, page, limit })}`);
}

export function getSupportTicket(ticketId) {
  return get(`/api/support/tickets/${encodeURIComponent(ticketId)}`);
}

export function replySupportTicket(ticketId, message) {
  return post(`/api/support/tickets/${encodeURIComponent(ticketId)}/reply`, { message });
}

export function addTicketInternalNote(ticketId, message) {
  return post(`/api/support/tickets/${encodeURIComponent(ticketId)}/internal-notes`, { message });
}

export function updateTicketStatus(ticketId, status) {
  return patch(`/api/support/tickets/${encodeURIComponent(ticketId)}/status`, { status });
}

export function assignTicket(ticketId, assigneeId) {
  return patch(`/api/support/tickets/${encodeURIComponent(ticketId)}/assign`, { assigneeId });
}

export function listSupportTeam() {
  return get('/api/support/team');
}

export function listSupportDisputes({ status, page = 1, limit = 20 } = {}) {
  return get(`/api/support/disputes${qs({ status, page, limit })}`);
}

export function listSupportReports({ status, resourceType, page = 1, limit = 20 } = {}) {
  return get(`/api/support/reports${qs({ status, resourceType, page, limit })}`);
}

export function listEscalatedListings({ page = 1, limit = 20 } = {}) {
  return get(`/api/support/listings${qs({ page, limit })}`);
}
