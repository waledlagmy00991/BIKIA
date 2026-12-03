import { NextResponse } from 'next/server';
import { filterAuctions, parseAuctionFilters } from '@bikia/catalog/auctions';
import { getAuction, listAuctions, normalizeAuction } from '@/lib/auctions/backend';
import { bearerAuthHeader, bearerCompanyId, bearerSubject } from '@/lib/auth/server/bearer';
import { backendBase, backendMessage, callBackend } from '@/lib/backend/client';

const fail = (status, error) => NextResponse.json({ error }, { status });

export async function GET(request) {
  if (!backendBase()) return fail(501, 'Auctions are unavailable right now.');
  const { searchParams } = new URL(request.url);
  const query = Object.fromEntries(searchParams.entries());
  const all = await listAuctions();
  let items = filterAuctions(all, parseAuctionFilters(query));

  if (searchParams.get('mine') === 'true') {
    const companyId = bearerCompanyId(request);
    const userId = bearerSubject(request);
    items = items.filter((item) => {
      if (companyId && item.sellerCompanyId) return String(item.sellerCompanyId) === companyId;
      return userId ? String(item.creatorId ?? '') === userId : false;
    });
  }

  return NextResponse.json({ success: true, data: items });
}

export async function POST(request) {
  if (!backendBase()) return fail(501, 'Auctions are unavailable right now.');

  const auth = bearerAuthHeader(request);
  if (!auth) return fail(401, 'Sign in required.');

  const contentType = request.headers.get('content-type') || '';
  const options = { method: 'POST', headers: { Authorization: auth }, timeout: 120_000 };

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData().catch(() => null);
    if (!form) return fail(400, 'Invalid form data.');
    options.body = form;
  } else {
    const payload = await request.json().catch(() => null);
    if (!payload) return fail(400, 'Invalid request.');
    options.json = payload;
  }

  const result = await callBackend('/auctions', options);
  if (!result) return fail(502, 'Auctions are unavailable right now.');
  if (result.status >= 200 && result.status < 300) {
    const raw = result.data?.data ?? result.data;
    const normalized = normalizeAuction(raw) ?? raw;
    const enriched = normalized?.id ? (await getAuction(normalized.id, Date.now(), auth).catch(() => null)) : null;
    return NextResponse.json({ data: enriched ?? normalized }, { status: result.status });
  }

  const status = [400, 401, 403, 413, 422].includes(result.status) ? result.status : 502;
  const message = backendMessage(result.data, 'The auction could not be created.');
  return fail(status, message);
}
