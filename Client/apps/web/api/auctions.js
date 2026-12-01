import { post } from './client';

export function createAuction(payload) {
  return post('/api/auctions', payload);
}

export function auctionAction(id, body) {
  return post(`/api/auctions/${encodeURIComponent(id)}`, body);
}
