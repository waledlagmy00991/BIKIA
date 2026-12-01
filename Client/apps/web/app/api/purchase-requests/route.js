import { NextResponse } from 'next/server';
import {
  acceptPurchaseRequest,
  createPurchaseRequest,
  listBuyerRequests,
  listSellerRequests,
  payPurchaseRequest,
  rejectPurchaseRequest,
} from '@/lib/orders/backend';
import { currentSubject, failure, unauthorized } from '@/lib/orders/api';

function invalidAction() {
  return NextResponse.json({ error: 'Choose a valid purchase request action.', code: 'invalidState' }, { status: 400 });
}

export async function GET(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const view = new URL(request.url).searchParams.get('view');
  const result = view === 'seller' ? await listSellerRequests(subject) : await listBuyerRequests(subject);
  if (!result.ok) return failure(result);
  return NextResponse.json({ data: result.requests });
}

export async function POST(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const body = await request.json().catch(() => ({}));
  let result;
  let status = 200;
  if (body.action === 'create') {
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    const quantity = Number(body.quantity);
    if (!listingId || !Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json({ error: 'Please choose a valid quantity.', code: 'invalidState' }, { status: 400 });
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
    if (body.action === 'accept') {
      result = await acceptPurchaseRequest({ id: requestId, actorId: subject });
    } else if (body.action === 'reject') {
      result = await rejectPurchaseRequest({ id: requestId, actorId: subject });
    } else if (body.action === 'pay') {
      result = await payPurchaseRequest({ id: requestId, actorId: subject });
    } else {
      return invalidAction();
    }
  }

  if (!result.ok) return failure(result);
  return NextResponse.json({ data: result.request }, { status });
}
