import { NextResponse } from 'next/server';
import { registerSchema } from '@/lib/auth/auth-schema';
import { registerAccount } from '@/lib/auth/server/account-backend';
import { createSessionToken, sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth/server/session';
import { clientIp, rateLimit } from '@/lib/auth/server/rate-limit';
import { fieldErrors, GENERIC_ERROR, readJson, tooMany } from '@/lib/auth/server/http';
import { sessionConfigIssue } from '@/lib/auth/server/config';

export async function POST(req) {
  try {
    const ip = rateLimit(`register:ip:${clientIp(req)}`, 10, 15 * 60_000);
    if (!ip.ok) return tooMany(ip);

    const parsed = registerSchema.safeParse(await readJson(req)); // validated again here; the browser's checks are only a convenience
    if (!parsed.success) return NextResponse.json({ error: 'Please check the form and try again.', fields: fieldErrors(parsed.error.issues) }, { status: 400 });

    const em = rateLimit(`register:email:${parsed.data.email.toLowerCase()}`, 5, 60 * 60_000);
    if (!em.ok) return tooMany(em);

    // fail before touching the backend: otherwise an account could be created and the sign-in cookie then fail to sign
    const cfg = sessionConfigIssue();
    if (cfg) return NextResponse.json({ error: cfg.error }, { status: cfg.status });

    const r = await registerAccount(parsed.data);
    if (!r.ok) return NextResponse.json({ error: r.error, ...(r.field ? { fields: { [r.field]: r.error } } : {}) }, { status: r.status });
    if (r.kind === 'verify') return NextResponse.json({ ok: true, next: 'verify' }, { status: 201 });

    // the backend really created the account: sign the new user in through the normal session mechanism
    const res = NextResponse.json({ ok: true, next: 'dashboard' }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, createSessionToken(r.subject, false), sessionCookieOptions(false));
    return res;
  } catch {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 500 });
  }
}
