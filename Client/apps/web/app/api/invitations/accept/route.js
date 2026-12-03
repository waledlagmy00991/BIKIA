import { NextResponse } from 'next/server';
import { backendMessage, callBackend } from '@/lib/backend/client';

async function handleAccept(request) {
  const url = new URL(request.url);
  let token = url.searchParams.get('token') ?? '';
  if (!token && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    if (typeof body?.token === 'string') token = body.token;
  }
  if (!token) {
    return NextResponse.json({ message: 'Invitation token is required' }, { status: 400 });
  }
  const result = await callBackend('/invitations/accept', {
    method: 'POST',
    query: { token },
  });
  if (!result) {
    return NextResponse.json({ message: 'Unable to reach invitation service.' }, { status: 502 });
  }
  if (result.status >= 200 && result.status < 300) {
    return NextResponse.json(result.data, { status: result.status });
  }
  const message = backendMessage(result.data, 'This invitation link is invalid or has expired.');
  return NextResponse.json({ message }, { status: result.status });
}

export async function GET(request) {
  return handleAccept(request);
}

export async function POST(request) {
  return handleAccept(request);
}
