'use client';
import { useRef, useState } from 'react';
import { Choice, Field, Select, TextArea, TextInput } from './CreateFields';
import {
  IMAGE_TYPES,
  LIMITS,
  MATERIAL_CONDITIONS,
  MATERIAL_SPECS,
  VIDEO_TYPES,
  errorText,
  isOtherCategory,
} from '@/lib/listings/create';
import s from './CreateListing.module.css';

async function fingerprint(file) {
  const bytes = await file.arrayBuffer();
  if (globalThis.crypto?.subtle) {
    const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
    return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (const b of new Uint8Array(bytes)) {
    h1 = Math.imul(h1 ^ b, 2654435761);
    h2 = Math.imul(h2 ^ b, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${bytes.byteLength}-${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)}`;
}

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

const Cross = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export default function StepMaterial(props) {
  const { form, set, errors, t, lang, categories = [], categoriesError = '', onRetryCategories } = props;
  const e = (k) => errorText(t, errors[k]);
  const specs = MATERIAL_SPECS[form.category];
  const [imgNote, setImgNote] = useState('');
  const [vidNote, setVidNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState('');
  const imgRef = useRef(null);
  const vidRef = useRef(null);

  const imagesRef = useRef(form.images);
  imagesRef.current = form.images;

  const addImages = async (files) => {
    const notes = new Set();
    let ok = [];
    for (const f of files) {
      if (!IMAGE_TYPES.includes(f.type)) notes.add(t('listings.new.err.imgType'));
      else if (f.size > LIMITS.imageBytes) notes.add(t('listings.new.err.imgSize'));
      else ok.push(f);
    }

    const seen = new Set(imagesRef.current.map((i) => i.hash));
    const fresh = [];
    for (const file of ok) {
      const hash = await fingerprint(file).catch(() => null);
      if (hash && seen.has(hash)) notes.add(t('listings.new.err.imgDup'));
      else {
        if (hash) seen.add(hash);
        fresh.push({ file, hash });
      }
    }

    const current = imagesRef.current;
    const room = LIMITS.imagesMax - current.length;
    if (fresh.length > room) {
      notes.add(t('listings.new.err.imgFull').replace('{max}', LIMITS.imagesMax));
      fresh.length = Math.max(room, 0);
    }
    setImgNote([...notes].join(' '));
    if (fresh.length) {
      const next = [
        ...current,
        ...fresh.map(({ file, hash }) => ({
          id: uid(),
          file,
          hash,
          url: URL.createObjectURL(file),
        })),
      ];
      imagesRef.current = next;
      set({ images: next });
    }
  };

  const removeImage = (id) => {
    const img = form.images.find((i) => i.id === id);
    if (img) URL.revokeObjectURL(img.url);
    setImgNote('');
    const next = form.images.filter((i) => i.id !== id);
    imagesRef.current = next;
    set({ images: next });
  };

  const videosRef = useRef(form.videos);
  videosRef.current = form.videos;
  const vidBusy = useRef(false);

  const addVideos = async (files) => {
    if (!files.length || vidBusy.current) return;
    vidBusy.current = true;
    setBusy(true);
    setVidNote('');
    const notes = [];
    const accepted = [];
    let room = LIMITS.videosMax - videosRef.current.length;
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
    vidBusy.current = false;
    setBusy(false);
    setVidNote(notes.join(' '));
    if (accepted.length) {
      const next = [...videosRef.current, ...accepted];
      videosRef.current = next;
      set({ videos: next });
    }
  };

  const removeVideo = (id) => {
    const v = form.videos.find((x) => x.id === id);
    if (v) URL.revokeObjectURL(v.url);
    setVidNote('');
    const next = form.videos.filter((x) => x.id !== id);
    videosRef.current = next;
    set({ videos: next });
  };

  const drop = (kind, handler) => ({
    onDragOver: (ev) => {
      ev.preventDefault();
      setDrag(kind);
    },
    onDragLeave: () => setDrag(''),
    onDrop: (ev) => {
      ev.preventDefault();
      setDrag('');
      handler([...ev.dataTransfer.files]);
    },
  });

  const imagesError = [imgNote, e('images')].filter(Boolean).join(' ');
  const videoError = vidNote || e('videos');

  return (
    <div className={s.grid2}>
      <Field id="lc-title" label={t('listings.new.f.title')} error={e('title')} full>
        <TextInput id="lc-title" value={form.title} onChange={(v) => set({ title: v })} error={e('title')} placeholder={t('listings.new.ph.title')} />
      </Field>

      <Field id="lc-category" label={t('listings.new.f.category')} error={e('category') || categoriesError} full>
        <Select id="lc-category" value={form.category} onChange={(v) => set({ category: v, specification: '', customCategory: isOtherCategory(v, categories) ? form.customCategory : '', }) } error={e('category') || categoriesError} placeholder={t('listings.new.select')}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        {categoriesError && onRetryCategories && (
          <button type="button" className={s.linkBtn} onClick={onRetryCategories}>
            {t('common.retry') || 'Retry'}
          </button>
        )}
      </Field>

      {isOtherCategory(form.category, categories) && (
        <Field id="lc-customCategory" label={t('listings.new.f.customCategory')} error={e('customCategory')} full>
          <TextInput id="lc-customCategory" value={form.customCategory} onChange={(v) => set({ customCategory: v })} error={e('customCategory')} placeholder={t('listings.new.ph.customCategory')} maxLength={60} />
        </Field>
      )}

      <Choice name="condition" legend={t('listings.new.f.condition')} value={form.condition} onChange={(v) => set({ condition: v })} error={e('condition')} full options={MATERIAL_CONDITIONS.map((c) => ({ value: c, label: c === 'used' ? t('listings.new.cond.used') : t(`listings.cond.${c}`), }))} />

      <Field id="lc-specification" label={t('listings.new.f.specification')} error={e('specification')} full>
        {specs?.length ? (
          <Select id="lc-specification" value={form.specification} onChange={(v) => set({ specification: v })} error={e('specification')} placeholder={t('listings.new.select')}>
            {specs.map((x) => (
              <option key={x.value} value={x.value}>
                {lang === 'ar' ? x.ar : x.en}
              </option>
            ))}
          </Select>
        ) : (
          <TextArea id="lc-specification" value={form.specification} onChange={(v) => set({ specification: v })} error={e('specification')} placeholder={t('listings.new.ph.specification')} maxLength={LIMITS.descriptionMax} />
        )}
      </Field>

      <div className={`${s.full} ${s.media}`}>
        <span className={s.mediaLabel} id="lc-images-label">
          {t('listings.new.f.images')}
        </span>
        <p className={s.hint}>{t('listings.new.hint.images')}</p>
        <label className={`${s.drop} ${drag === 'img' ? s.dropOver : ''}`} {...drop('img', addImages)}>
          <input ref={imgRef} className={s.fileInput} type="file" accept={IMAGE_TYPES.join(',')} multiple aria-labelledby="lc-images-label" aria-invalid={!!imagesError} aria-describedby={imagesError ? 'lc-images-err' : undefined} onChange={(ev) => { addImages([...ev.target.files]); ev.target.value = ''; }} />
          <span>{t('listings.new.drop.images')}</span>
          <small>{t('listings.new.drop.count').replace('{n}', form.images.length).replace('{max}', LIMITS.imagesMax)}</small>
        </label>
        {imagesError && (
          <p id="lc-images-err" className={s.err} role="alert">
            {imagesError}
          </p>
        )}
        {form.images.length > 0 && (
          <ul className={s.thumbs}>
            {form.images.map((i) => (
              <li key={i.id} className={s.thumb}>
                <img src={i.url} alt={i.file.name} />
                <button type="button" className={s.remove} onClick={() => removeImage(i.id)} aria-label={`${t('listings.new.remove')}: ${i.file.name}`}>
                  <Cross />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={`${s.full} ${s.media}`}>
        <span className={s.mediaLabel} id="lc-video-label">
          {t('listings.new.f.video')}
        </span>
        <p className={s.hint}>{t('listings.new.hint.video')}</p>
        {form.videos.map((v) => (
          <div key={v.id} className={s.videoBox}>
            <video src={v.url} controls preload="metadata" />
            <div className={s.videoMeta}>
              <span>{v.file.name}</span>
              <small>{t('listings.new.video.length').replace('{s}', v.duration)}</small>
              <button type="button" className={s.linkBtn} onClick={() => removeVideo(v.id)}>
                {t('listings.new.remove')}
              </button>
            </div>
          </div>
        ))}
        {form.videos.length < LIMITS.videosMax && (
          <label className={`${s.drop} ${drag === 'vid' ? s.dropOver : ''}`} {...drop('vid', addVideos)}>
            <input ref={vidRef} className={s.fileInput} type="file" accept={VIDEO_TYPES.join(',')} multiple aria-labelledby="lc-video-label" aria-invalid={!!videoError} aria-describedby={videoError ? 'lc-video-err' : undefined} onChange={(ev) => { addVideos([...ev.target.files]); ev.target.value = ''; }} />
            <span>{busy ? '…' : t('listings.new.drop.video')}</span>
            <small>{t('listings.new.drop.count').replace('{n}', form.videos.length).replace('{max}', LIMITS.videosMax)}</small>
          </label>
        )}
        {videoError && (
          <p id="lc-video-err" className={s.err} role="alert">
            {videoError}
          </p>
        )}
      </div>
    </div>
  );
}
