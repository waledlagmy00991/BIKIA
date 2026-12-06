import { NextResponse } from 'next/server';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { callBackend } from '@/lib/backend/client';
import { currentSubject, unauthorized } from '@/lib/orders/api';

export async function GET(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const auth = bearerAuthHeader(request);
  if (!auth) return unauthorized();

  const backendRes = await callBackend('/orders', {
    headers: { Authorization: auth },
    query: { limit: 100, scope: 'personal' },
  });
  if (!backendRes) {
    return NextResponse.json(
      { error: 'Orders are unavailable right now.', code: 'unavailableService' },
      { status: 502 },
    );
  }
  return NextResponse.json(backendRes.data, { status: backendRes.status });
}
