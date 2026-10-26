import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth/server/session';

/* POST /api/auth/logout: logs the user out by deleting the session cookie. */
export async function POST(req) {
  const res = NextResponse.redirect(new URL('/login', req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
