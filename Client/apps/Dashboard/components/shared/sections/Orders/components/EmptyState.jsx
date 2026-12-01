// Shown where order cards normally appear. No records are ever invented.
export default function EmptyState({ title, description }) {
  return (
    <div className="so-empty">
      <svg className="so-emptyIcon" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16 24 6l18 10v16L24 42 6 32V16Z" />
        <path d="m6 16 18 10 18-10M24 26v16" />
      </svg>
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}
