import { NextResponse } from 'next/server';
import { getPurchaseRequest } from '@/lib/orders/backend';
import { currentSubject, failure, unauthorized } from '@/lib/orders/api';

export async function GET(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  const result = await getPurchaseRequest(id);
  if (!result.ok) return failure(result);
  if (String(result.request.buyerId) !== subject) {
    return NextResponse.json({ error: 'That purchase request was not found.', code: 'notFound' }, { status: 404 });
  }
  return NextResponse.json({ data: result.request });
}
