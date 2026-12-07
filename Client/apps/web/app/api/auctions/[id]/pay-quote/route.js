import { NextResponse } from 'next/server';
import { currentSubject, unauthorized } from '@/lib/auctions/api';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { backendBase, backendMessage, callBackend } from '@/lib/backend/client';

export async function GET(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();
  if (!backendBase()) {
    return NextResponse.json({ error: 'Auctions are unavailable right now.' }, { status: 501 });
  }

  const { id } = await params;
  const addressId = new URL(request.url).searchParams.get('addressId');
  const auth = bearerAuthHeader(request);

  const result = await callBackend(
    `/auctions/${encodeURIComponent(id)}/pay-quote${addressId ? `?addressId=${encodeURIComponent(addressId)}` : ''}`,
    { headers: { Authorization: auth } },
  );
  if (!result) {
    return NextResponse.json({ error: 'Auctions are unavailable right now.' }, { status: 502 });
  }
  if (result.status >= 200 && result.status < 300) {
    return NextResponse.json({ data: result.data?.data ?? result.data });
  }
  const status = [400, 401, 403, 404, 409, 422].includes(result.status) ? result.status : 502;
  return NextResponse.json(
    { error: backendMessage(result.data, 'The payment quote could not be loaded.') },
    { status },
  );
}
