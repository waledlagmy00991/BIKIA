import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

const AI_SERVICE_URL = (
  process.env.AI_SERVICE_URL ||
  'https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io'
).replace(/\/+$/, '');

let cachedAiKey = null;
function resolveAiApiKey() {
  const fromEnv = (process.env.AI_SERVICE_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  if (cachedAiKey !== null) return cachedAiKey;
  for (const rel of ['../../../chatbot/keys/ai_key.txt', '../../chatbot/keys/ai_key.txt', '../chatbot/keys/ai_key.txt']) {
    try {
      const val = readFileSync(path.resolve(process.cwd(), rel), 'utf8').trim();
      if (val) {
        cachedAiKey = val;
        return val;
      }
    } catch {}
  }
  cachedAiKey = '';
  return '';
}

export async function POST(request) {
  const apiKey = resolveAiApiKey();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'AI_SERVICE_API_KEY is not configured on the server' },
      { status: 503 },
    );
  }

  let incoming;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data' }, { status: 400 });
  }

  const audio = incoming.get('audio');
  if (!audio) {
    return NextResponse.json({ error: 'Missing audio field' }, { status: 400 });
  }

  const upstreamForm = new FormData();
  upstreamForm.append('audio', audio, audio.name || 'search-audio');

  let upstream;
  try {
    upstream = await fetch(`${AI_SERVICE_URL}/ai/voice-search`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
    });
  } catch {
    return NextResponse.json({ error: 'Voice search service is unreachable' }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok && data?.detail && !data?.error) {
    return NextResponse.json({ ...data, error: data.detail }, { status: upstream.status });
  }
  return NextResponse.json(data, { status: upstream.status });
}
