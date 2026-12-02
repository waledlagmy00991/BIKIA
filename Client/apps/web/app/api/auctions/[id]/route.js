import { NextResponse } from 'next/server';
import { currentSubject, unauthorized } from '@/lib/auctions/api';
import { backendConfigIssue } from '@/lib/auth/server/config';
import { bearerToken } from '@/lib/auth/server/bearer';
import { backendMessage, callBackend } from '@/lib/backend/client';

const ACTION_PATHS = {
  deposit: 'participants',
  bid: 'bids',
  pay: 'pay',
  'accept-offer': 'accept-offer',
  'seller-decision': 'seller-decision',
};

const fail = (status, error) => NextResponse.json({ error }, { status });

function invalidAction() {
  return NextResponse.json({ error: 'Choose a valid auction action.', code: 'invalidState' }, { status: 400 });
}

function actionPayload(payload) {
  if (payload.action === 'bid') return { amount: Number(payload.amount) };
  if (payload.action === 'seller-decision') return { decision: payload.decision };
  return {};
}

export async function POST(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  const payload = await request.json().catch(() => null);
  const path = ACTION_PATHS[payload?.action];
  if (!path) return invalidAction();
  if (backendConfigIssue('Auctions')) return fail(501, 'Auctions are unavailable right now.');

  const auth = bearerToken(request);
  const result = await callBackend(`/auctions/${encodeURIComponent(id)}/${path}`, {
    method: 'POST',
    json: actionPayload(payload),
    headers: { Authorization: auth },
    timeout: 120_000,
  });
  if (!result) return fail(502, 'Auctions are unavailable right now.');
  if (result.status >= 200 && result.status < 300) {
    return NextResponse.json({ data: result.data?.data ?? result.data });
  }

  const status = [400, 401, 403, 409, 422].includes(result.status) ? result.status : 502;
  const message = backendMessage(result.data, 'The auction action could not be completed.');
  return fail(status, message);
}
