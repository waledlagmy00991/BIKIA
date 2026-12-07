import { NextResponse } from 'next/server';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { callBackend } from '@/lib/backend/client';
import { currentSubject, unauthorized } from '@/lib/orders/api';

export async function GET(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  const addressId = new URL(request.url).searchParams.get('addressId');
  const auth = bearerAuthHeader(request);
  if (!auth) return unauthorized();

  const backendRes = await callBackend(
    `/purchase-requests/${encodeURIComponent(id)}/pay-quote${addressId ? `?addressId=${encodeURIComponent(addressId)}` : ''}`,
    { headers: { Authorization: auth } },
  );
  if (!backendRes) {
    return NextResponse.json({ error: 'Payment quote is unavailable right now.' }, { status: 502 });
  }
  if (backendRes.status >= 200 && backendRes.status < 300) {
    return NextResponse.json({ data: backendRes.data?.data ?? backendRes.data });
  }
  return NextResponse.json(
    { error: backendRes.data?.message ?? 'Payment quote failed.' },
    { status: backendRes.status },
  );
}
