import { NextResponse } from 'next/server';
import { bearerSubject } from '@/lib/auth/server/bearer';

const MESSAGES = {
  auth: 'Sign in required.',
  notFound: 'That auction was not found.',
  closed: 'This auction is not open for bids.',
  depositRequired: 'Pay the participation deposit before bidding.',
  depositForfeited: 'This participation deposit was forfeited.',
  invalidAmount: 'Enter a valid bid amount.',
  belowMinimum: 'Your bid is below the next minimum bid.',
  invalidState: 'This auction action is no longer available.',
  notAllowed: 'You cannot perform this action.',
  expired: 'The 24-hour window has ended.',
  unavailable: 'Auctions are unavailable right now.',
};

export function currentSubject(request) {
  return bearerSubject(request);
}

export function unauthorized() {
  return NextResponse.json({ error: MESSAGES.auth, code: 'auth' }, { status: 401 });
}

export function failure(result) {
  const body = { error: MESSAGES[result.code] ?? MESSAGES.unavailable, code: result.code };
  return NextResponse.json(body, { status: result.status });
}
