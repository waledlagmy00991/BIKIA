import { NextResponse } from 'next/server';

export async function GET(request) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  const target = new URL('/invitations/accept', request.url);
  if (token) target.searchParams.set('token', token);
  return NextResponse.redirect(target);
}
