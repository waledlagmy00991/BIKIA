import { NextResponse } from 'next/server';
import { currentSubject, unauthorized } from '@/lib/auctions/api';
import { getAuction } from '@/lib/auctions/backend';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { backendBase, backendMessage, callBackend } from '@/lib/backend/client';

const ACTION_PATHS = {
  deposit: 'participants',
  bid: 'bids',
  pay: 'pay',
  'accept-offer': 'pay',
  'seller-decision': 'seller-decision',
};

function errorCodeFromMessage(message) {
  const lower = String(message ?? '').toLowerCase();
  if (lower.includes('not found')) return 'notFound';
  if (lower.includes('another company must place a bid')) return 'turnRequired';
  if (lower.includes('deposit') && lower.includes('forfeit')) return 'depositForfeited';
  if (lower.includes('deposit')) return 'depositRequired';
  if (lower.includes('insufficient') || lower.includes('balance')) return 'insufficientFunds';
  if (lower.includes('address')) return 'addressRequired';
  if (lower.includes('increment')) return 'invalidStep';
  if (lower.includes('at least') || lower.includes('higher than') || lower.includes('minimum')) return 'belowMinimum';
  if (
    lower.includes('own auction') ||
    lower.includes('not allowed') ||
    lower.includes('only a company owner') ||
    lower.includes('only the listing company')
  ) {
    return 'notAllowed';
  }
  if (lower.includes('seller decision') || lower.includes('winning offer')) return 'invalidState';
  if (lower.includes('not currently open') || lower.includes('not open') || lower.includes('ended')) return 'closed';
  if (lower.includes('expired') || lower.includes('window')) return 'expired';
  if (lower.includes('verified') || lower.includes('sign in')) return 'auth';
  return undefined;
}

const fail = (status, error, code) => NextResponse.json({ error, ...(code ? { code } : {}) }, { status });

function invalidAction() {
  return NextResponse.json({ error: 'Choose a valid auction action.', code: 'invalidState' }, { status: 400 });
}

function actionPayload(payload) {
  if (payload.action === 'bid') return { amount: Number(payload.amount) };
  if (payload.action === 'seller-decision') return { decision: payload.decision };
  if ((payload.action === 'pay' || payload.action === 'accept-offer') && typeof payload.addressId === 'string') {
    return { addressId: payload.addressId };
  }
  return {};
}

export async function GET(request, { params }) {
  if (!backendBase()) return fail(501, 'Auctions are unavailable right now.');
  const { id } = await params;
  const auth = bearerAuthHeader(request);
  const auction = await getAuction(id, Date.now(), auth);
  if (!auction) return fail(404, 'Auction not found.', 'notFound');
  return NextResponse.json({ success: true, data: auction });
}

export async function POST(request, { params }) {
  const subject = currentSubject(request);
  if (!subject) return unauthorized();

  const { id } = await params;
  const payload = await request.json().catch(() => null);
  const path = ACTION_PATHS[payload?.action];
  if (!path) return invalidAction();
  if (!backendBase()) return fail(501, 'Auctions are unavailable right now.');

  const auth = bearerAuthHeader(request);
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

  const status = [400, 401, 403, 404, 409, 422].includes(result.status) ? result.status : 502;
  const message = backendMessage(result.data, 'The auction action could not be completed.');
  return fail(status, message, errorCodeFromMessage(message));
}
