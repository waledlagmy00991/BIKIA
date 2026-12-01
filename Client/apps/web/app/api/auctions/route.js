import { NextResponse } from 'next/server';
import { backendConfigIssue } from '@/lib/auth/server/config';
import { bearerToken } from '@/lib/auth/server/bearer';
import { backendMessage, callBackend } from '@/lib/backend/client';

const fail = (status, error) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const payload = await request.json().catch(() => null);
  if (!payload) return fail(400, 'Invalid request.');
  if (backendConfigIssue('Auctions')) return fail(501, 'Auctions are unavailable right now.');

  const auth = bearerToken(request);
  if (!auth) return fail(401, 'Sign in required.');

  const result = await callBackend('/auctions', {
    method: 'POST',
    json: payload,
    headers: { Authorization: auth },
    timeout: 120_000,
  });
  if (!result) return fail(502, 'Auctions are unavailable right now.');
  if (result.status >= 200 && result.status < 300) {
    return NextResponse.json({ data: result.data?.data ?? result.data }, { status: result.status });
  }

  const status = [400, 401, 403, 413, 422].includes(result.status) ? result.status : 502;
  const message = backendMessage(result.data, 'The auction could not be created.');
  return fail(status, message);
}
