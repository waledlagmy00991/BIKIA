'use client';

import { useEffect, useRef, useState } from 'react';
import { isVoiceSearchConfigured, transcribeSearchAudio } from '@/api/voice-search';
import styles from './filter.module.css';

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

const pickMimeType = () =>
  MIME_TYPES.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) || '';

export default function VoiceSearch({ labels }) {
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const buttonRef = useRef(null);

  const release = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    release();
  }, []);

  const start = async () => {
    setError('');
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
        release();
        setPhase('busy');
        try {
          const extension = type.split('/')[1]?.split(';')[0] || 'webm';
          const transcript = await transcribeSearchAudio(blob, `search.${extension}`);
          const form = buttonRef.current?.closest('form');
          const input = form?.querySelector('input[name="q"]');
          if (!form || !input) throw new Error(labels.failed);
          input.value = transcript;
          setPhase('idle');
          form.requestSubmit();
        } catch {
          setPhase('idle');
          setError(labels.failed);
        }
      };

      recorder.start();
      setPhase('recording');
    } catch {
      release();
      setError(labels.micDenied);
    }
  };

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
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
