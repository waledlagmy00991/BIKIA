const VOICE_SEARCH_URL = (process.env.NEXT_PUBLIC_AI_VOICE_SEARCH_URL || '/api/ai/voice-search').trim();

export function isVoiceSearchConfigured() {
  return Boolean(VOICE_SEARCH_URL);
}

export async function transcribeSearchAudio(blob, fileName = 'search-audio') {
  const formData = new FormData();
  formData.append('audio', blob, fileName);

  const response = await fetch(VOICE_SEARCH_URL, { method: 'POST', body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || data?.error || data?.detail || 'Voice search request failed');
  }

  const transcript = pickTranscript(data);
  if (!transcript) throw new Error('Empty transcript');
  return transcript;
}

function pickTranscript(payload) {
  const candidates = [
    payload?.data?.text,
    payload?.data?.transcript,
    payload?.data?.query,
    payload?.text,
    payload?.transcript,
    payload?.query,
  ];
  const found = candidates.find((value) => typeof value === 'string' && value.trim());
  return found ? found.trim() : '';
}
