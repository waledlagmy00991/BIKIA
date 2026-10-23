#!/usr/bin/env node
/**
 * `npm run dev`: prepares local env, starts the dev auth backend (:4100) and `next dev` together.
 * Development only. It refuses to run with NODE_ENV=production.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import fs from 'node:fs';
import { ensureDevEnv, DEV_ENV } from './setup-env.mjs';

if (process.env.NODE_ENV === 'production') { console.error('[dev] refusing to start the development backend with NODE_ENV=production.'); process.exit(1); }

const state = ensureDevEnv();
if (state !== 'ok') console.log(`[dev] .env.development.local ${state === 'created' ? 'created' : 'updated (session secret added)'}`);

// the seed account comes from the same file Next reads, so the form's demo credentials always match
const env = Object.fromEntries(fs.readFileSync(DEV_ENV, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

const inUse = (port) => new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(true)); s.once('listening', () => s.close(() => ok(false))); s.listen(port, '127.0.0.1'); });
if (await inUse(4100)) { console.error('[dev] port 4100 is already in use (is another dev backend running?). Stop it, then retry.'); process.exit(1); }

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const kids = [
  spawn(process.execPath, ['scripts/dev-auth-backend.mjs'], { stdio: 'inherit', env: { ...process.env, DEV_SEED_EMAIL: env.DEV_SEED_EMAIL, DEV_SEED_PASSWORD: env.DEV_SEED_PASSWORD } }),
  spawn(process.execPath, [nextBin, 'dev', ...process.argv.slice(2)], { stdio: 'inherit' }),
];
const stop = (code = 0) => { for (const k of kids) k.kill(); process.exit(code); };
for (const k of kids) k.on('exit', (c) => stop(c ?? 0));
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop());
