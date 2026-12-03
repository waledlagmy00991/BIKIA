export default function Thumb({ order }) {
  const initials = order.title.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className="so-thumb" style={{ '--h': order.tone }} aria-hidden="true">
      <span>{initials}</span>
      <em>{order.kind === 'auction' ? '⚖' : '▣'}</em>
    </div>
  );
}
