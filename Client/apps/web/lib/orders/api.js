import { NextResponse } from 'next/server';
import { bearerSubject } from '@/lib/auth/server/bearer';

const MESSAGES = {
  auth: 'Sign in required.',
  notFound: 'That purchase request was not found.',
  unavailable: 'That quantity is no longer available.',
  belowMinimum: 'The quantity is below the minimum order.',
  invalidState: 'This request can no longer be changed.',
  notAllowed: 'You cannot perform this action.',
  expired: 'The payment window has ended.',
  unavailableService: 'Purchase requests are unavailable right now.',
};

export function currentSubject(request) {
  return bearerSubject(request);
}

export function unauthorized() {
  return NextResponse.json({ error: MESSAGES.auth, code: 'auth' }, { status: 401 });
}

export function failure(result) {
  const code = result.code === 'unavailable' && result.status === 502 ? 'unavailableService' : result.code;
  return NextResponse.json({ error: MESSAGES[code] ?? MESSAGES.unavailableService, code }, { status: result.status });
}
