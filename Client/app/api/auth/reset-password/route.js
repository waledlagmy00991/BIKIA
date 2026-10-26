import { NextResponse } from 'next/server';
import { resetSchema } from '@/lib/auth/auth-schema';
import { confirmPasswordReset } from '@/lib/auth/server/account-backend';
import { clientIp, rateLimit } from '@/lib/auth/server/rate-limit';
import { fieldErrors, GENERIC_ERROR, readJson, tooMany } from '@/lib/auth/server/http';

export async function POST(req) {
  try {
    const ip = rateLimit(`reset:ip:${clientIp(req)}`, 10, 15 * 60_000); // also limits token guessing
    if (!ip.ok) return tooMany(ip);

    const parsed = resetSchema.safeParse(await readJson(req));
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error.issues);
      if (fields.token) return NextResponse.json({ error: 'This reset link is invalid or has expired. Please request a new one.', code: 'INVALID_TOKEN' }, { status: 400 });
      return NextResponse.json({ error: 'Please check the form and try again.', fields }, { status: 400 });
    }

    // the backend verifies the token, stores the new password, and burns it so it cannot be reused
    const r = await confirmPasswordReset(parsed.data.token, parsed.data.password);
    if (!r.ok) {
      return NextResponse.json({
        error: r.error,
        ...('code' in r && r.code ? { code: r.code } : {}),
        ...(r.field ? { fields: { [r.field]: r.error } } : {})
      }, { status: r.status });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 500 });
  }
}
