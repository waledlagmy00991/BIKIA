import { NextResponse } from 'next/server';
import { callBackend } from '@/lib/backend/client';

export async function GET(request) {
  const auth = request.headers.get('authorization');
  if (!auth) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const result = await callBackend('/auth/me', { headers: { Authorization: auth } });
  if (!result) {
    return NextResponse.json({ error: 'The service is temporarily unavailable.' }, { status: 502 });
  }
  if (result.status !== 200) {
    return NextResponse.json(result.data ?? { error: 'Request failed.' }, { status: result.status });
  }

  const user = result.data?.data?.user ?? result.data?.user ?? {};
  return NextResponse.json({
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      avatarUrl: user.avatarUrl ?? null,
      bio: user.bio ?? null,
      interests: user.interests ?? null,
      createdAt: user.createdAt ?? null,
      roles: user.roles,
      company: result.data?.data?.company ?? result.data?.company ?? null,
    },
  });
}
