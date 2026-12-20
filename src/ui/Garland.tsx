/** A string of twinkling fairy lights across the top of the page. */
const COLORS = ['#f2c14e', '#d62f4b', '#5fb49c', '#f7f1e3', '#7aa5e8'];

export default function Garland({ count = 26 }: { count?: number }) {
  const w = 1000;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = (i + 0.5) * (w / count);
    const f = (x % (w / 3)) / (w / 3);
    const sag = 4 * f * (1 - f) * 19; // follows the quadratic swag
    return { x, y: 8 + sag, c: COLORS[i % COLORS.length], d: (i * 0.37) % 2.2 };
  });
  const path = `M0,6 Q${w / 6},44 ${w / 3},6 Q${w / 2},44 ${(2 * w) / 3},6 Q${(5 * w) / 6},44 ${w},6`;
  return (
    <svg className="garland" viewBox={`0 0 ${w} 50`} preserveAspectRatio="none" aria-hidden="true">
      <path d={path} fill="none" stroke="#2b3a55" strokeWidth="2" />
      {bulbs.map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.y})`}>
          <rect x="-2.5" y="-1" width="5" height="4" fill="#2b3a55" />
          <ellipse cx="0" cy="9" rx="4.2" ry="6.5" fill={b.c} className="bulb" style={{ animationDelay: `${b.d}s`, color: b.c }} />
        </g>
      ))}
    </svg>
  );
}
