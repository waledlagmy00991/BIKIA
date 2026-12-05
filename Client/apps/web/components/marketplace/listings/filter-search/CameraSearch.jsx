'use client';

import { useEffect, useRef, useState } from 'react';
import { searchImageUrl, uploadSearchImage } from '@/api/listings';
import styles from './filter.module.css';

export default function CameraSearch({ labels, image = '' }) {
  const [imageId, setImageId] = useState(image || '');
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [stream, setStream] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    setImageId(image || '');
  }, [image]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  useEffect(() => () => {
    stream?.getTracks().forEach((track) => track.stop());
  }, [stream]);

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, open, photo]);

  const stopStream = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
  };

  const openCamera = async () => {
    setMenuOpen(false);
    setOpen(true);
    setError('');
    setPhoto(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      setStream(media);
    } catch {
      setOpen(false);
      fileRef.current?.click();
    }
  };

  const closeCamera = () => {
    stopStream();
    if (photo?.preview) URL.revokeObjectURL(photo.preview);
    setPhoto(null);
    setError('');
    setOpen(false);
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, 1280 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], 'search.jpg', { type: 'image/jpeg' });
      setPhoto({ file, preview: URL.createObjectURL(blob) });
    }, 'image/jpeg', 0.85);
  };

  const retake = () => {
    if (photo?.preview) URL.revokeObjectURL(photo.preview);
    setPhoto(null);
  };

  const usePhoto = async () => {
    if (!photo || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await uploadSearchImage(photo.file);
      const id = res?.data?.id;
      if (!id) throw new Error('Upload failed');
      setImageId(id);
      closeCamera();
    } catch (err) {
      setError(err?.message || labels.uploading);
    } finally {
      setBusy(false);
    }
  };

  const onFilePicked = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const res = await uploadSearchImage(file);
      const id = res?.data?.id;
      if (id) setImageId(id);
    } catch (err) {
      setError(err?.message || labels.uploading);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input type="hidden" name="image" value={imageId} />
      {imageId && (
        <span className={styles.imgChip}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={searchImageUrl(imageId)} alt="" />
          <button
            type="button"
            className={styles.imgChipRemove}
            onClick={() => setImageId('')}
            aria-label={labels.removePhoto}
          >
            ×
          </button>
        </span>
      )}
      <span className={styles.camWrap} ref={wrapRef}>
      <button
        type="button"
        className={styles.camBtn}
        onClick={() => setMenuOpen((v) => !v)}
        aria-label={labels.camera}
        title={labels.camera}
        aria-expanded={menuOpen}
      >
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
          <circle cx="12" cy="13.5" r="3.2" />
        </svg>
      </button>

      {menuOpen && (
        <div className={styles.camMenu} role="menu">
          <button
            type="button"
            role="menuitem"
            className={styles.camMenuItem}
            onClick={() => {
              setMenuOpen(false);
              fileRef.current?.click();
            }}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="9" cy="10" r="1.6" />
              <path d="m4 18 5-5 3 3 4-4 4 4" />
            </svg>
            <span>{labels.fromGallery}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.camMenuItem}
            onClick={openCamera}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
              <circle cx="12" cy="13.5" r="3.2" />
            </svg>
            <span>{labels.takePhoto}</span>
          </button>
        </div>
      )}
      </span>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={onFilePicked}
      />

      {open && (
        <div className={styles.camOverlay} onClick={closeCamera} role="dialog" aria-modal="true">
          <div className={styles.camCard} onClick={(e) => e.stopPropagation()}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.preview} alt="" className={styles.camPreview} />
            ) : (
              <video ref={videoRef} autoPlay playsInline muted className={styles.camVideo} />
            )}
            <div className={styles.camActions}>
              {photo ? (
                <>
                  <button type="button" className={styles.camGhost} onClick={retake} disabled={busy}>
                    {labels.retake}
                  </button>
                  <button type="button" className={styles.camPrimary} onClick={usePhoto} disabled={busy}>
                    {busy ? labels.uploading : labels.usePhoto}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className={styles.camGhost} onClick={closeCamera}>
                    {labels.cancel}
                  </button>
                  <button type="button" className={styles.camPrimary} onClick={capture}>
                    {labels.takePhoto}
                  </button>
                </>
              )}
            </div>
            {error && <p className={styles.camError} role="alert">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
