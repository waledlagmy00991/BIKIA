import { NextResponse } from 'next/server';

export async function GET(req) {
  const token = new URL(req.url).searchParams.get('token');
  const target = new URL('/verify-email', req.url);
  if (token) target.searchParams.set('token', token);
  return NextResponse.redirect(target, 303);
}
