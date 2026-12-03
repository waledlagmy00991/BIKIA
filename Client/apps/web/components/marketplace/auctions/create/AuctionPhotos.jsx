'use client';

import { useEffect, useRef, useState } from 'react';
import { IMAGE_TYPES } from '@/lib/listings/create';
import { LIMITS } from '@/lib/auctions/create';
import s from '../../listings/create/CreateListing.module.css';
import a from './AuctionWizard.module.css';

const LEAVE_MS = 180;

async function fingerprint(file) {
  if (!globalThis.crypto?.subtle) return `${file.size}-${file.name}-${file.lastModified}`;
  const bytes = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const Cross = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const Upload = () => (
  <svg className={a.dropIcon} viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16" />
  </svg>
);

export default function AuctionPhotos({ images, set, error, t }) {
  const [note, setNote] = useState('');
  const [over, setOver] = useState(false);
  const [leaving, setLeaving] = useState([]);
  const current = useRef(images);
  const timers = useRef([]);
  current.current = images;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const addFiles = async (files) => {
    const notes = new Set();
    const seen = new Set(current.current.map((image) => image.hash));
    const fresh = [];
    for (const file of files) {
      if (!IMAGE_TYPES.includes(file.type)) {
        notes.add(t('listings.new.err.imgType'));
        continue;
      }
      if (file.size > LIMITS.imageBytes) {
        notes.add(t('listings.new.err.imgSize'));
        continue;
      }
      const hash = await fingerprint(file).catch(() => null);
      if (hash && seen.has(hash)) {
        notes.add(t('listings.new.err.imgDup'));
        continue;
      }
      if (hash) seen.add(hash);
      fresh.push({ file, hash });
    }
    const room = LIMITS.imagesMax - current.current.length;
    if (fresh.length > room) {
      notes.add(t('listings.new.err.imgFull').replace('{max}', LIMITS.imagesMax));
      fresh.length = Math.max(room, 0);
    }
    setNote([...notes].join(' '));
    if (!fresh.length) return;
    const added = fresh.map(({ file, hash }) => ({ id: uid(), file, hash, url: URL.createObjectURL(file) }));
    const next = [...current.current, ...added];
    current.current = next;
    set({ images: next });
  };

  const remove = (id) => {
    setLeaving((list) => [...list, id]);
    const timer = setTimeout(() => {
      const image = current.current.find((item) => item.id === id);
      if (image) URL.revokeObjectURL(image.url);
      const next = current.current.filter((item) => item.id !== id);
      current.current = next;
      setLeaving((list) => list.filter((item) => item !== id));
      setNote('');
      set({ images: next });
    }, LEAVE_MS);
    timers.current.push(timer);
  };

  const message = [note, error].filter(Boolean).join(' ');

  return (
    <div className={`${s.full} ${s.media}`}>
      <span className={s.mediaLabel} id="auc-photos-label">
        {t('auc.new.f.photos')}
      </span>
      <p className={s.hint}>{t('listings.new.hint.images')}</p>
      <label className={`${s.drop} ${a.drop} ${over ? s.dropOver : ''}`} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); addFiles([...event.dataTransfer.files]); }}>
        <input className={s.fileInput} type="file" accept={IMAGE_TYPES.join(',')} multiple aria-labelledby="auc-photos-label" aria-invalid={!!message} aria-describedby={message ? 'auc-photos-err' : undefined} onChange={(event) => { addFiles([...event.target.files]); event.target.value = ''; }} />
        <Upload />
        <span>{t('listings.new.drop.images')}</span>
        <small>{t('listings.new.drop.count').replace('{n}', images.length).replace('{max}', LIMITS.imagesMax)}</small>
      </label>
      {message && (
        <p id="auc-photos-err" className={s.err} role="alert">
          {message}
        </p>
      )}
      {images.length > 0 && (
        <ul className={s.thumbs}>
          {images.map((image) => (
            <li key={image.id} className={`${s.thumb} ${a.thumbIn} ${leaving.includes(image.id) ? a.thumbOut : ''}`}>
              <img src={image.url} alt={image.file.name} />
              <button type="button" className={s.remove} onClick={() => remove(image.id)} aria-label={`${t('listings.new.remove')}: ${image.file.name}`}>
                <Cross />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
