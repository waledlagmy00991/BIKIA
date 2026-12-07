import { NextResponse } from 'next/server';
import { bearerAuthHeader, bearerCompanyId } from '@/lib/auth/server/bearer';
import { callBackend } from '@/lib/backend/client';
import { getPurchaseRequest } from '@/lib/orders/backend';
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
    shippingAmount: request.shippingAmount == null ? 0 : Number(request.shippingAmount),
    deliveryAddress: request.deliveryAddress ?? null,
    shippingResponsibility: request.shippingResponsibility ?? null,
    status,
    createdAt: request.createdAt,
    respondedAt: request.respondedAt ?? null,
    deadline: Number.isFinite(deadline) ? deadline : null,
    paidAt: request.paidAt ?? null,
    orderStatus: request.orderStatus ?? null,
    buyerUserId: request.buyerUserId ?? null,
    buyerCompanyId: request.buyerId ?? null,
  };
}

export async function GET(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  const auth = bearerAuthHeader(request);

  if (auth) {
    const backendRes = await callBackend('/purchase-requests', { headers: { Authorization: auth } });
    if (backendRes?.status === 200) {
      const payload = backendRes.data?.data ?? backendRes.data ?? {};
      const rows = [...(payload.buyer ?? []), ...(payload.seller ?? [])];
      const match = rows.find((row) => String(row?.id) === String(id));
      if (match) {
        const normalized = normalizeRequest(match);
        const companyId = bearerCompanyId(request);
        const isBuyer =
          String(match.buyerUserId ?? '') === subject || (companyId && String(match.buyerId ?? '') === companyId);
        if (!isBuyer) {
          return NextResponse.json(
            { error: 'That purchase request was not found.', code: 'notFound' },
            { status: 404 },
          );
        }
        return NextResponse.json({ data: normalized });
      }
    }
  }

  const result = await getPurchaseRequest(id);
  if (!result.ok) return failure(result);
  if (String(result.request.buyerId) !== subject) {
    return NextResponse.json({ error: 'That purchase request was not found.', code: 'notFound' }, { status: 404 });
  }
  return NextResponse.json({ data: result.request });
}
