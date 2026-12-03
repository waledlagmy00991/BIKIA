import { NextResponse } from 'next/server';
import { bearerSubject } from '@/lib/auth/server/bearer';

const MESSAGES = {
  auth: 'Sign in required.',
  notFound: 'That inspection was not found.',
  notAllowed: 'Only the listing seller can complete this inspection.',
  invalidState: 'This inspection is not available right now.',
  invalidData: 'Choose a listing or auction to inspect.',
  unavailable: 'Inspections are unavailable right now.',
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
