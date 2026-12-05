'use client';

export default function MessageAvatar({ name, avatarUrl }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <span className="sup-msgAvatar" aria-hidden="true">
      {avatarUrl ? <img src={avatarUrl} alt="" loading="lazy" /> : initial}
    </span>
  );
}
