export default function Field({ label, children }) {
  return (
    <div className="so-field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
