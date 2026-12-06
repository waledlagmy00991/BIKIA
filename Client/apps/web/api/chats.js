import { get, post } from './client';

export function listConversations() {
  return get('/chats');
}

export function getConversation(orderId) {
  return get(`/chats/orders/${encodeURIComponent(orderId)}`);
}

export function sendChatMessage(orderId, body) {
  return post(`/chats/orders/${encodeURIComponent(orderId)}/messages`, { body });
}
