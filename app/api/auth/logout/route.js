import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth/server/session';

/**
 * POST /api/auth/logout
 * Forgets the session and sends the browser to the sign-in screen. Status 303 ("See Other") tells the browser to follow the
 * redirect with a plain GET, which is what we want after a form POST.
 */
export async function POST(req) {
  const res = NextResponse.redirect(new URL('/login', req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
