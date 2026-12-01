import { REQUEST_STATUS, acceptedDeadline, isOverdue, NOTE_MAX } from '@bikia/catalog/orders';

const ORDERS_API = process.env.ORDERS_API_URL?.trim().replace(/\/+$/, '') || null;

const unavailable = () => ({ ok: false, status: 502, code: 'unavailableService' });

const text = (value, max) =>
  String(value ?? '')
    .trim()
    .slice(0, max);

async function callRemote(path, options = {}) {
  if (!ORDERS_API) return unavailable();
  try {
    const response = await fetch(`${ORDERS_API}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, status: response.status, code: payload.code ?? 'unavailable' };
    return { ok: true, data: payload.data ?? payload };
  } catch {
    return unavailable();
  }
}

function normalizeRequest(request, now = Date.now()) {
  if (!request) return null;
  const status = isOverdue(request, now) ? REQUEST_STATUS.EXPIRED : request.status;
  return {
    ...request,
    status,
    quantity: Number(request.quantity ?? 0),
    unitPrice: Number(request.unitPrice ?? 0),
    acceptedQuantity: request.acceptedQuantity == null ? null : Number(request.acceptedQuantity),
    acceptedUnitPrice: request.acceptedUnitPrice == null ? null : Number(request.acceptedUnitPrice),
    total: request.total == null ? null : Number(request.total),
    deadline: acceptedDeadline(request),
  };
}

function requestsFrom(data) {
  return (Array.isArray(data) ? data : []).map((request) => normalizeRequest(request));
}

export async function listBuyerRequests(buyerId) {
  const result = await callRemote(`/buyer/${encodeURIComponent(buyerId)}`);
  if (!result.ok) return result;
  return { ok: true, requests: requestsFrom(result.data) };
}

export async function listSellerRequests(sellerId) {
  const result = await callRemote(`/seller/${encodeURIComponent(sellerId)}`);
  if (!result.ok) return result;
  return { ok: true, requests: requestsFrom(result.data) };
}

export async function getPurchaseRequest(id) {
  const result = await callRemote(`/${encodeURIComponent(id)}`);
  if (!result.ok) return result;
  return { ok: true, request: normalizeRequest(result.data) };
}

export async function createPurchaseRequest({ buyerId, listingId, quantity, noteToSeller }) {
  const result = await callRemote('', {
    method: 'POST',
    body: JSON.stringify({
      buyerId,
      listingId,
      quantity: Number(quantity),
      noteToSeller: text(noteToSeller, NOTE_MAX),
    }),
  });
  if (!result.ok) return result;
  return { ok: true, request: normalizeRequest(result.data) };
}

export async function acceptPurchaseRequest({ id, actorId }) {
  const result = await callRemote(`/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    body: JSON.stringify({ actorId }),
  });
  if (!result.ok) return result;
  return { ok: true, request: normalizeRequest(result.data) };
}

export async function rejectPurchaseRequest({ id, actorId }) {
  const result = await callRemote(`/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ actorId }),
  });
  if (!result.ok) return result;
  return { ok: true, request: normalizeRequest(result.data) };
}

export async function payPurchaseRequest({ id, actorId }) {
  const result = await callRemote(`/${encodeURIComponent(id)}/pay`, {
    method: 'POST',
    body: JSON.stringify({ actorId }),
  });
  if (!result.ok) return result;
  return { ok: true, request: normalizeRequest(result.data) };
}
