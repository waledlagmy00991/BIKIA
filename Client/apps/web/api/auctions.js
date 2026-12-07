import { get, post } from './client';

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
      durationDays: raw.durationDays != null ? Number(raw.durationDays) : null,
      listingStatus: raw.listingStatus ?? raw.listing?.status ?? null,
      startedAt: raw.startedAt ?? null,
      startAt: raw.startedAt ?? raw.startsAt ?? raw.startAt ?? null,
      endAt: raw.endAt ?? raw.endsAt ?? null,
    },
  };
}

export function auctionAction(id, body) {
  return post(`/api/auctions/${encodeURIComponent(id)}`, body);
}

export function getAuctionPayQuote(id, addressId) {
  const query = addressId ? `?addressId=${encodeURIComponent(addressId)}` : '';
  return get(`/api/auctions/${encodeURIComponent(id)}/pay-quote${query}`);
}
