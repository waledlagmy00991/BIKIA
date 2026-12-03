import { post } from './client';

export async function createAuction(payload) {
  const res = await post('/auctions', payload);
  const raw = res?.data;
  if (!raw || typeof raw !== 'object') return res;
  return {
    ...res,
    data: {
      ...raw,
      title: raw.title ?? raw.listing?.title ?? '',
      startingPrice: Number(raw.startingPrice ?? raw.listing?.price ?? 0),
      endAt: raw.endAt ?? raw.endsAt ?? null,
    },
  };
}

export function auctionAction(id, body) {
  return post(`/api/auctions/${encodeURIComponent(id)}`, body);
}
