import { NextResponse } from 'next/server';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { backendMessage, callBackend } from '@/lib/backend/client';
import {
  acceptPurchaseRequest,
  createPurchaseRequest,
  listBuyerRequests,
  listSellerRequests,
  payPurchaseRequest,
  rejectPurchaseRequest,
} from '@/lib/orders/backend';
import { currentSubject, failure, unauthorized } from '@/lib/orders/api';

const STATUS_MAP = {
  pending: 'pending',
  approved: 'accepted',
  price_change_pending: 'pending',
  rejected: 'rejected',
  expired: 'expired',
  paid: 'paid',
  cancelled: 'cancelled',
};

function normalizeRequest(request) {
  if (!request || typeof request !== 'object') return null;
  const status = STATUS_MAP[String(request.status ?? '').toLowerCase()] ?? 'pending';
  const deadline = status === 'accepted' && request.paymentDeadline ? Date.parse(request.paymentDeadline) : null;
  return {
    id: request.id,
    listingId: request.listingId,
    listingTitle: request.listingTitle ?? '',
    unit: request.unit ?? '',
    quantity: Number(request.quantity ?? request.requestedQuantity ?? 0),
    acceptedQuantity: request.acceptedQuantity == null ? null : Number(request.acceptedQuantity),
    unitPrice: Number(request.unitPrice ?? request.listingPriceAtRequest ?? 0),
    acceptedUnitPrice: request.acceptedUnitPrice == null ? null : Number(request.acceptedUnitPrice),
    total: request.total == null ? null : Number(request.total),
    status,
    createdAt: request.createdAt,
    respondedAt: request.respondedAt ?? null,
    deadline: Number.isFinite(deadline) ? deadline : null,
    paidAt: request.paidAt ?? null,
    orderId: request.orderId ?? null,
    orderStatus: request.orderStatus ?? null,
    shippingStatus: request.shippingStatus ?? null,
    shippingResponsibility: request.shippingResponsibility ?? null,
    deliveryAddress: request.deliveryAddress ?? null,
    shippingCarrier: request.shippingCarrier ?? null,
    trackingNumber: request.trackingNumber ?? null,
    trackingUrl: request.trackingUrl ?? null,
    shippedAt: request.shippedAt ?? null,
    deliveredAt: request.deliveredAt ?? null,
    escrowReleaseAt: request.escrowReleaseAt ?? null,
    noteToSeller: request.noteToSeller ?? null,
    image: request.image ?? null,
    buyerName: request.buyerName ?? null,
    sellerName: request.sellerName ?? null,
  };
}

function requestsFromBackend(data, view) {
  const payload = data?.data ?? data ?? {};
  const rows = view === 'seller' ? (payload.seller ?? []) : (payload.buyer ?? []);
  return rows.map(normalizeRequest).filter(Boolean);
}

async function backendRequests(view, auth) {
  if (!auth) return null;
  const backendRes = await callBackend('/purchase-requests', {
    headers: { Authorization: auth },
    query: { scope: 'personal' },
  });
  if (backendRes?.status !== 200) return null;
  return requestsFromBackend(backendRes.data, view);
}

function invalidAction() {
  return NextResponse.json({ error: 'Choose a valid purchase request action.', code: 'invalidState' }, { status: 400 });
}

export async function GET(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const view = new URL(request.url).searchParams.get('view');
  const auth = bearerAuthHeader(request);

  const backendRows = await backendRequests(view, auth);
  if (backendRows) return NextResponse.json({ data: backendRows });

  const result = view === 'seller' ? await listSellerRequests(subject) : await listBuyerRequests(subject);
  if (result.ok) return NextResponse.json({ data: result.requests });
  return failure(result);
}

export async function POST(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const body = await request.json().catch(() => ({}));
  const auth = bearerAuthHeader(request);
  let result;
  let status = 200;
  if (body.action === 'create') {
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    const quantity = Number(body.quantity);
    if (!listingId || !Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json({ error: 'Please choose a valid quantity.', code: 'invalidState' }, { status: 400 });
    }
    if (auth) {
      const backendRes = await callBackend('/purchase-requests', {
        method: 'POST',
        headers: { Authorization: auth },
        json: { listingId, requestedQuantity: quantity, noteToSeller: body.noteToSeller },
      });
      if (backendRes) {
        if (backendRes.status >= 200 && backendRes.status < 300) {
          return NextResponse.json({ data: backendRes.data?.data ?? backendRes.data }, { status: backendRes.status });
        }
        return NextResponse.json(
          { error: backendMessage(backendRes.data, 'Request failed.'), code: backendRes.data?.code },
          { status: backendRes.status },
        );
      }
    }
    result = await createPurchaseRequest({
      buyerId: subject,
      listingId,
      quantity,
      noteToSeller: body.noteToSeller,
    });
    status = 201;
  } else {
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    if (!requestId) return invalidAction();
    const backendPath = {
      accept: `/purchase-requests/${encodeURIComponent(requestId)}/approve`,
      reject: `/purchase-requests/${encodeURIComponent(requestId)}/reject`,
      pay: `/purchase-requests/${encodeURIComponent(requestId)}/pay`,
    }[body.action];
    if (!backendPath) return invalidAction();

    if (auth) {
      const backendRes = await callBackend(backendPath, {
        method: 'PATCH',
        headers: { Authorization: auth },
        json: body.action === 'pay' && typeof body.addressId === 'string' ? { addressId: body.addressId } : undefined,
      });
      if (backendRes) {
        if (backendRes.status >= 200 && backendRes.status < 300) {
          return NextResponse.json({ data: backendRes.data?.data ?? backendRes.data });
        }
        return NextResponse.json(
          { error: backendMessage(backendRes.data, 'Request failed.') },
          { status: backendRes.status },
        );
      }
    }

    if (body.action === 'accept') {
      result = await acceptPurchaseRequest({ id: requestId, actorId: subject });
    } else if (body.action === 'reject') {
      result = await rejectPurchaseRequest({ id: requestId, actorId: subject });
    } else {
      result = await payPurchaseRequest({ id: requestId, actorId: subject });
    }
  }

  if (!result.ok) return failure(result);
  return NextResponse.json({ data: result.request }, { status });
}
