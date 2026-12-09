'use client';

import { useEffect, useRef, useState } from 'react';
import { isVoiceSearchConfigured, transcribeSearchAudio } from '@/api/voice-search';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './filter.module.css';

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
const SILENCE_THRESHOLD = 0.015;
const SILENCE_STOP_MS = 1800;
const MAX_RECORDING_MS = 15000;

const pickMimeType = () =>
  MIME_TYPES.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) || '';

const getSpeechRecognition = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

export default function VoiceSearch({ labels }) {
  const { lang } = usePreferences();
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const buttonRef = useRef(null);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const audioCtxRef = useRef(null);
  const silenceRafRef = useRef(null);
  const maxTimerRef = useRef(null);

  const getSearchInput = () => {
    const form = buttonRef.current?.closest('form');
    const input = form?.querySelector('input[name="q"]');
    return { form, input };
  };

  const stopLiveRecognition = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {}
    }
  };

  const stopSilenceMonitor = () => {
    if (silenceRafRef.current) {
      cancelAnimationFrame(silenceRafRef.current);
      silenceRafRef.current = null;
    }
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const release = () => {
    stopLiveRecognition();
    stopSilenceMonitor();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = () => {
    stopLiveRecognition();
    stopSilenceMonitor();
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const startSilenceMonitor = (stream) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const data = new Float32Array(analyser.fftSize);
      let heardSpeech = false;
      let silenceStartedAt = null;

      const tick = () => {
        if (recorderRef.current?.state !== 'recording') return;
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);

        if (rms > SILENCE_THRESHOLD) {
          heardSpeech = true;
          silenceStartedAt = null;
        } else if (heardSpeech) {
          if (silenceStartedAt === null) silenceStartedAt = Date.now();
          else if (Date.now() - silenceStartedAt >= SILENCE_STOP_MS) {
            stop();
            return;
          }
        }
        silenceRafRef.current = requestAnimationFrame(tick);
      };

      silenceRafRef.current = requestAnimationFrame(tick);
      maxTimerRef.current = setTimeout(() => stop(), MAX_RECORDING_MS);
    } catch {}
  };

  const startLiveRecognition = () => {
    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.interimResults = true;
      rec.continuous = true;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript || '';
        }
        const cleaned = combined.trim();
        if (!cleaned) return;
        liveTranscriptRef.current = cleaned;
        const { input } = getSearchInput();
        if (input) {
          input.value = cleaned;
          input.focus();
        }
      };

      rec.onerror = () => {};
      rec.onend = () => {};
      recognitionRef.current = rec;
      rec.start();
    } catch {}
  };

  const start = async () => {
    setError('');
    liveTranscriptRef.current = '';

    if (!isVoiceSearchConfigured()) {
      setError(labels.unavailable);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      streamRef.current = stream;
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const type = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        const liveFallback = liveTranscriptRef.current;
        release();
        setPhase('busy');

        try {
          const extension = type.split('/')[1]?.split(';')[0] || 'webm';
          const transcript = await transcribeSearchAudio(blob, `search.${extension}`);
          const { form, input } = getSearchInput();
          if (!form || !input) throw new Error(labels.failed);
          input.value = transcript;
          setPhase('idle');
          form.requestSubmit();
        } catch (err) {
          const { form, input } = getSearchInput();
          if (liveFallback && form && input) {
            input.value = liveFallback;
            setPhase('idle');
            form.requestSubmit();
            return;
          }
          setPhase('idle');
          setError(err?.message || labels.failed);
        }
      };

      recorder.start(250);
      setPhase('recording');
      startLiveRecognition();
      startSilenceMonitor(stream);
    } catch {
      release();
      setError(labels.micDenied);
    }
  };

  const recording = phase === 'recording';
  const busy = phase === 'busy';
  const label = recording ? labels.stop : busy ? labels.transcribing : labels.voice;
  const buttonProps = {
    ref: buttonRef,
    type: 'button',
    className: `${styles.camBtn} ${recording ? styles.micRecording : ''}`,
    onClick: recording ? stop : start,
    disabled: busy,
    'aria-pressed': recording,
    'aria-label': label,
    title: label,
  };

  return (
    <span className={styles.micWrap}>
      <button {...buttonProps}>
        {recording ? (
          <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden>
            <rect x="7" y="7" width="10" height="10" rx="2" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
            <path d="M12 17.5V21" />
          </svg>
        )}
      </button>
      {error && <span className={styles.micError} role="alert">{error}</span>}
    </span>
  );
}
