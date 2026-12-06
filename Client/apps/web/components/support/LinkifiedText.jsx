'use client';

import styles from './LinkifiedText.module.css';

const URL_RE = /https?:\/\/[^\s<>"'()]+/g;
const TRAILING_RE = /[.,;:!?)\]]+$/;
const VIDEO_RE = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;

export default function LinkifiedText({ text, watchLabel = 'Watch video' }) {
  const body = typeof text === 'string' ? text : '';
  if (!body) return null;

  const urls = body.match(URL_RE) ?? [];
  const parts = body.split(URL_RE);
  const nodes = [];

  parts.forEach((part, index) => {
    if (part) nodes.push(part);
    const raw = urls[index];
    if (!raw) return;
    const url = raw.replace(TRAILING_RE, '');
    const trailing = raw.slice(url.length);
    if (VIDEO_RE.test(url)) {
      nodes.push(
        <a
          key={`u${index}`}
          className={styles.videoLink}
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          <span className={styles.play} aria-hidden="true">▶</span>
          {watchLabel}
        </a>,
      );
    } else {
      nodes.push(
        <a
          key={`u${index}`}
          className={styles.link}
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {url}
        </a>,
      );
    }
    if (trailing) nodes.push(trailing);
  });

  return <>{nodes}</>;
}
