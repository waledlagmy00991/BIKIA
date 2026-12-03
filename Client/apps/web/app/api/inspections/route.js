import { NextResponse } from 'next/server';
import { currentSubject, unauthorized } from '@/lib/inspections/api';
import { backendConfigIssue } from '@/lib/auth/server/config';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { backendMessage, callBackend } from '@/lib/backend/client';

const fail = (status, error) => NextResponse.json({ error }, { status });

function invalidAction() {
  return NextResponse.json({ error: 'Choose a valid inspection action.', code: 'invalidData' }, { status: 400 });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = {};
  for (const key of ['listingId', 'auctionId', 'sellerId']) {
    const value = searchParams.get(key);
    if (value) query[key] = value;
  }
  const auth = bearerAuthHeader(request);
  if (!auth) return fail(401, 'Sign in required.');

  const result = await callBackend('/inspections', {
    query,
    headers: { Authorization: auth },
  });
  if (!result) return fail(502, 'Inspections are unavailable right now.');
  return NextResponse.json(result.data ?? {}, { status: result.status });
}

export async function POST(request) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const payload = await request.json().catch(() => ({}));
  let path = '/inspections';
  let json = {};
  if (payload.action === 'request') {
    const auctionId = typeof payload.auctionId === 'string' ? payload.auctionId.trim() : '';
    if (auctionId) {
      path = `/auctions/${encodeURIComponent(auctionId)}/inspections`;
      json = payload.scheduledAt ? { scheduledAt: payload.scheduledAt } : {};
    } else {
      json = { listingId: payload.listingId, auctionId: payload.auctionId, actorId: subject };
    }
  } else if (payload.action === 'complete') {
    const inspectionId = typeof payload.inspectionId === 'string' ? payload.inspectionId.trim() : '';
    if (!inspectionId) return invalidAction();
    path = `/inspections/${encodeURIComponent(inspectionId)}/complete`;
    json = { actorId: subject };
  } else {
    return invalidAction();
  }

  if (backendConfigIssue('Inspections')) return fail(501, 'Inspections are unavailable right now.');

  const auth = bearerAuthHeader(request);
  const result = await callBackend(path, {
    method: 'POST',
    json,
    headers: { Authorization: auth },
    timeout: 120_000,
  });
  if (!result) return fail(502, 'Inspections are unavailable right now.');
  if (result.status >= 200 && result.status < 300) {
    return NextResponse.json({ data: result.data?.data ?? result.data }, { status: result.status });
  }

  const status = [400, 401, 403, 404, 409, 422].includes(result.status) ? result.status : 502;
  const message = backendMessage(result.data, 'The inspection could not be saved.');
  return fail(status, message);
}
