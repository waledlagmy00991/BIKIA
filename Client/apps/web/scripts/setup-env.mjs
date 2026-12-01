import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const APP_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DEV_ENV = path.join(APP_ROOT, '.env.development.local');
export const DEV_BACKEND = 'http://localhost:3000/api';

const has = (text, key, minLength = 1) => {
  const line = text.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return Boolean(line && line[1].trim().length >= minLength);
};

export function ensureDevEnv() {
  if (!fs.existsSync(DEV_ENV)) {
    fs.writeFileSync(
      DEV_ENV,
      `# Local development settings (created by \`npm run dev\`; loaded by \`next dev\`, never by \`next start\`).
AUTH_SESSION_SECRET=${randomBytes(32).toString('hex')}
BACKEND_API_URL=${DEV_BACKEND}
NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=false
`,
      { mode: 0o600 },
    );
    return 'created';
  }
  const text = fs.readFileSync(DEV_ENV, 'utf8');
  const missing = [];
  if (!has(text, 'AUTH_SESSION_SECRET', 32)) missing.push(`AUTH_SESSION_SECRET=${randomBytes(32).toString('hex')}`);
  if (!has(text, 'BACKEND_API_URL')) missing.push(`BACKEND_API_URL=${DEV_BACKEND}`);
  if (!missing.length) return 'ok';
  fs.appendFileSync(DEV_ENV, `${text.endsWith('\n') ? '' : '\n'}${missing.join('\n')}\n`);
  return 'updated';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log(`[setup] .env.development.local: ${ensureDevEnv()}`);
}
