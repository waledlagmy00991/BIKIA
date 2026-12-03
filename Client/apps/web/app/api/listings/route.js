import { NextResponse } from 'next/server';
import { backendConfigIssue } from '@/lib/auth/server/config';
import { bearerAuthHeader } from '@/lib/auth/server/bearer';
import { backendMessage, callBackend } from '@/lib/backend/client';

const fail = (status, error) => NextResponse.json({ error }, { status });

export async function POST(request) {
  const form = await request.formData().catch(() => null);
  if (!form) return fail(400, 'Invalid request.');
  if (backendConfigIssue('Listings')) return fail(501, 'Listings are unavailable right now.');

  const auth = bearerAuthHeader(request);
  if (!auth) return fail(401, 'Sign in required.');

  const result = await callBackend('/listings', {
    method: 'POST',
    body: form,
    headers: { Authorization: auth },
    timeout: 120_000,
  });
  if (!result) return fail(502, 'Listings are unavailable right now.');
  if (result.status >= 200 && result.status < 300) {
    const created = NextResponse.json({ data: result.data.data ?? result.data }, { status: result.status });
    return created;
  }

  const passthrough = [400, 401, 403, 413, 422].includes(result.status);
  return fail(
    passthrough ? result.status : 502,
    backendMessage(result.data, 'The listing could not be created.'),
  );
}
