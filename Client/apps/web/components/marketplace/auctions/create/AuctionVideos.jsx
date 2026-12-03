'use client';

import { useRef, useState } from 'react';
import { VIDEO_TYPES } from '@/lib/listings/create';
import { LIMITS } from '@/lib/auctions/create';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function readDuration(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    const finish = (fn, arg) => {
      clearTimeout(timer);
      v.onloadedmetadata = null;
      v.onerror = null;
      v.removeAttribute('src');
      fn(arg);
    };
    const timer = setTimeout(() => finish(reject, new Error('read')), 10000);
    v.preload = 'metadata';
    v.onloadedmetadata = () => (
      Number.isFinite(v.duration) && v.duration > 0
        ? finish(resolve, v.duration)
        : finish(reject, new Error('duration'))
    );
    v.onerror = () => finish(reject, new Error('read'));
    v.src = url;
  });
}

export default function AuctionVideos({ videos, set, error, t }) {
  const [note, setNote] = useState('');
  const [over, setOver] = useState(false);
  const current = useRef(videos);
  const busy = useRef(false);
  current.current = videos;

  const addVideos = async (files) => {
    if (!files.length || busy.current) return;
    busy.current = true;
    setNote('');
    const notes = [];
    const accepted = [];
    let room = LIMITS.videosMax - current.current.length;
    for (const file of files) {
      const say = (msg) => notes.push(`${file.name}: ${msg}`);
      if (!VIDEO_TYPES.includes(file.type)) {
        say(t('listings.new.err.videoType'));
        continue;
      }
      if (file.size > LIMITS.videoBytes) {
        say(t('listings.new.err.videoSize'));
        continue;
      }
      if (room <= 0) {
        notes.push(t('listings.new.err.videoFull').replace('{max}', LIMITS.videosMax));
        break;
      }
      const url = URL.createObjectURL(file);
      try {
        const duration = await readDuration(url);
        if (duration < LIMITS.videoMin) throw new Error('short');
        if (duration > LIMITS.videoMax) throw new Error('long');
        accepted.push({
          id: uid(),
          file,
          url,
          duration: Math.round(duration * 10) / 10,
        });
        room -= 1;
      } catch (err) {
        URL.revokeObjectURL(url);
        const message = err.message === 'short'
          ? t('listings.new.err.videoShort').replace('{min}', LIMITS.videoMin)
          : err.message === 'long'
            ? t('listings.new.err.videoLong').replace('{max}', LIMITS.videoMax)
            : t('listings.new.err.videoRead');
        say(message);
      }
    }
    busy.current = false;
    setNote(notes.join(' '));
    if (accepted.length) {
      const next = [...current.current, ...accepted];
      current.current = next;
      set({ videos: next });
    }
  };

  const remove = (id) => {
    const video = current.current.find((item) => item.id === id);
    if (video) URL.revokeObjectURL(video.url);
    setNote('');
    const next = current.current.filter((item) => item.id !== id);
    current.current = next;
    set({ videos: next });
  };

  const message = [note, error].filter(Boolean).join(' ');

  return (
    <div className={`${s.full} ${s.media}`}>
      <span className={s.mediaLabel} id="auc-videos-label">
        {t('listings.new.f.video')}
      </span>
      <p className={s.hint}>{t('listings.new.hint.video')}</p>
      {videos.map((video) => (
        <div key={video.id} className={s.videoBox}>
          <video src={video.url} controls preload="metadata" />
          <div className={s.videoMeta}>
            <span>{video.file.name}</span>
            <small>{t('listings.new.video.length').replace('{s}', video.duration)}</small>
            <button type="button" className={s.linkBtn} onClick={() => remove(video.id)}>
              {t('listings.new.remove')}
            </button>
          </div>
        </div>
      ))}
      {videos.length < LIMITS.videosMax && (
        <label className={`${s.drop} ${a.drop} ${over ? s.dropOver : ''}`} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); addVideos([...event.dataTransfer.files]); }}>
          <input className={s.fileInput} type="file" accept={VIDEO_TYPES.join(',')} multiple aria-labelledby="auc-videos-label" aria-invalid={!!message} aria-describedby={message ? 'auc-videos-err' : undefined} onChange={(event) => { addVideos([...event.target.files]); event.target.value = ''; }} />
          <span>{t('listings.new.drop.video')}</span>
          <small>{t('listings.new.drop.count').replace('{n}', videos.length).replace('{max}', LIMITS.videosMax)}</small>
        </label>
      )}
      {message && (
        <p id="auc-videos-err" className={s.err} role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
