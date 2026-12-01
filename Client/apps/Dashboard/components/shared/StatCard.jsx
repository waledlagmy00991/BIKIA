const CARD_STYLE = {
  display: 'grid',
  gap: 12,
  padding: 20,
  border: '1px solid var(--line)',
  borderRadius: 16,
  background: 'var(--dash-card)',
};

const LABEL_STYLE = { color: 'var(--neon-soft)', fontSize: 13 };
const VALUE_STYLE = { color: 'var(--neon-soft)', fontSize: 26 };
const TONE_COLORS = { blue: '#6ba7e8', amber: '#d9a84e' };

export default function StatCard({ label, value, icon, tone }) {
  const iconColor = TONE_COLORS[tone] ?? 'var(--neon)';

  return (
    <article style={CARD_STYLE}>
      <span style={{ color: iconColor }}>
        {icon}
      </span>
      <span style={LABEL_STYLE}>{label}</span>
      <strong style={VALUE_STYLE}>{value}</strong>
    </article>
  );
}
