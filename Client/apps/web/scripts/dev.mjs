import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDevEnv } from './setup-env.mjs';

const APP_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_PORT = '3001';

if (process.env.NODE_ENV === 'production') {
  console.error('[dev] refusing to run the development server with NODE_ENV=production.');
  process.exit(1);
}

const envState = ensureDevEnv();

if (envState !== 'ok') console.log(`[dev] .env.development.local ${envState}`);

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const args = process.argv.slice(2);
const hasPort = args.some((arg) => arg === '-p' || arg === '--port' || arg.startsWith('--port='));
const portArgs = hasPort ? [] : ['-p', process.env.PORT || DEFAULT_PORT];

console.log('[dev] using BACKEND_API_URL for marketplace and account data.');

const child = spawn(process.execPath, [nextBin, 'dev', ...portArgs, ...args], { cwd: APP_ROOT, stdio: 'inherit' });

child.on('exit', (code) => process.exit(code ?? 0));

process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
