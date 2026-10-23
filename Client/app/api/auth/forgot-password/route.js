import { NextResponse } from 'next/server';
import { forgotSchema } from '@/lib/auth/auth-schema';
import { requestPasswordReset } from '@/lib/auth/server/account-backend';
import { clientIp, rateLimit } from '@/lib/auth/server/rate-limit';
import { fieldErrors, GENERIC_ERROR, readJson, tooMany } from '@/lib/auth/server/http';
import { endpointConfigIssue } from '@/lib/auth/server/config';

/** Where the e-mailed link points. AUTH_APP_URL is required in production: a Host header is attacker-controlled and must not decide where reset links go. */
function resetUrlBase(req) {
  const configured = process.env.AUTH_APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return `${configured}/reset-password`;
  if (process.env.NODE_ENV !== 'production') return `${new URL(req.url).origin}/reset-password`;
  return null;
}

export async function POST(req) {
  try {
    const ip = rateLimit(`forgot:ip:${clientIp(req)}`, 8, 15 * 60_000);
    if (!ip.ok) return tooMany(ip);

    const parsed = forgotSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: 'Enter a valid email address.', fields: fieldErrors(parsed.error.issues) }, { status: 400 });

    // per-address limit stops mailbombing a victim; over the limit we still answer the same way (no oracle)
    const em = rateLimit(`forgot:email:${parsed.data.email.toLowerCase()}`, 3, 60 * 60_000);
    if (!em.ok) return NextResponse.json({ ok: true });

    const base = resetUrlBase(req);
    if (!base) {
      const c = endpointConfigIssue('Password reset', 'AUTH_APP_URL');
      return NextResponse.json({ error: c.error }, { status: c.status });
    }

    const r = await requestPasswordReset(parsed.data.email, base);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 500 });
  }
}
