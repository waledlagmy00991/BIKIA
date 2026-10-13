/* start logo */

/** letter outline paths */
const LETTERS = [
  // B
  { x: 0, d: 'M 0 0 L 110 0 L 152 26 L 152 86 L 130 110 L 158 136 L 158 206 L 116 240 L 0 240 Z M 38 36 L 98 36 L 114 48 L 114 74 L 98 86 L 38 86 Z M 38 126 L 104 126 L 120 142 L 120 190 L 104 204 L 38 204 Z' },
  // i (1)
  { x: 152, d: 'M 0 76 L 40 70 L 40 240 L 0 240 Z' },
  // k
  { x: 196, d: 'M 0 0 L 40 0 L 40 146 L 100 70 L 148 70 L 80 158 L 152 240 L 104 240 L 40 174 L 40 240 L 0 240 Z' },
  // i (2)
  { x: 318, d: 'M 0 76 L 40 70 L 40 240 L 0 240 Z' },
  // a
  { x: 352, d: 'M 8 70 L 130 70 L 150 92 L 150 240 L 30 240 L 0 212 L 0 168 L 24 146 L 112 146 L 112 108 L 8 108 Z M 40 180 L 112 180 L 112 208 L 40 208 Z' },
];

/** brand lockup */
export default function BikiaLogo({ tagline }: { tagline?: string }) {
  return (
    <div className="brand">
      <span className="brand-mark" role="img" aria-label="Bikia">
        <svg className="brand-run" viewBox="170 120 860 450" aria-hidden>
          <g transform="translate(196 150) scale(1.6)" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {LETTERS.map((l, i) => (
              <path key={i} pathLength={100} d={l.d} transform={`translate(${l.x} 0)`} />
            ))}
          </g>
        </svg>
      </span>
      {tagline && <span className="brand-tag">{tagline}</span>}
    </div>
  );
}
/* end logo */
