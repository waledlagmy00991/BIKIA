import '../styles/seller-orders.css';

export default function Badge({ tone, children }) {
  return (
    <span className={`so-badge so-tone_${tone}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}
