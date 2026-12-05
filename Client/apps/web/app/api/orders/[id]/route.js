import { NextResponse } from 'next/server';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { callBackend } from '@/lib/backend/client';
import { currentSubject, unauthorized } from '@/lib/orders/api';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  if (!UUID_PATTERN.test(String(id))) {
    return NextResponse.json({ error: 'Order not found.', code: 'notFound' }, { status: 404 });
  }

  const auth = bearerAuthHeader(request);
  if (!auth) return unauthorized();

  const backendRes = await callBackend(`/orders/${encodeURIComponent(id)}`, {
    headers: { Authorization: auth },
  });
  if (!backendRes) {
    return NextResponse.json(
      { error: 'Orders are unavailable right now.', code: 'unavailableService' },
      { status: 502 },
    );
  }
  return NextResponse.json(backendRes.data, { status: backendRes.status });
}
