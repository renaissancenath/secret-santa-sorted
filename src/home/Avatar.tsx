import { useId } from 'react';
import type { AvatarLook } from '../api';

/** A little winter person, drawn in SVG from the wardrobe choices. */
export default function Avatar({ look, size = 120, walking = false, facing = 1 }: { look: AvatarLook; size?: number; walking?: boolean; facing?: 1 | -1 }) {
  const { skin, hair, hairColor, top, topColor, hat, scarf } = look;
  const dark = shade(topColor, -0.25);
  const light = shade(topColor, 0.35);
  const uid = useId().replace(/:/g, '');
  const ink = '#3a2418';
  const mitten = scarf !== 'none' ? scarf : light;
  return (
    <svg width={size} height={size * (200 / 120)} viewBox="0 0 120 200" className={`avatar-svg ${walking ? 'walking' : ''}`} aria-hidden="true">
      <defs>
        <radialGradient id={`face${uid}`} cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor={shade(skin, 0.18)} />
          <stop offset="1" stopColor={shade(skin, -0.12)} />
        </radialGradient>
        <linearGradient id={`coat${uid}`} x1="0" x2="1">
          <stop offset="0" stopColor={light} stopOpacity="0.35" />
          <stop offset="0.45" stopColor={topColor} stopOpacity="0" />
          <stop offset="1" stopColor={dark} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <g transform={facing === -1 ? 'translate(120 0) scale(-1 1)' : undefined} stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
        {/* shadow */}
        <ellipse cx="60" cy="194" rx="30" ry="5" fill="rgba(0,0,0,0.18)" stroke="none" />
        {/* legs + boots */}
        <g className="leg leg-l">
          <rect x="44" y="140" width="13" height="42" rx="6" fill="#2b3550" />
          <path d="M41 178h18v10a4 4 0 0 1-4 4H43a4 4 0 0 1-4-4z" fill="#5a3825" />
          <rect x="40" y="175" width="20" height="6" rx="3" fill="#f4efe6" />
        </g>
        <g className="leg leg-r">
          <rect x="63" y="140" width="13" height="42" rx="6" fill="#2b3550" />
          <path d="M61 178h18v10a4 4 0 0 1-4 4H63a4 4 0 0 1-4-4z" fill="#5a3825" />
          <rect x="60" y="175" width="20" height="6" rx="3" fill="#f4efe6" />
        </g>
        {/* back hair */}
        {hair === 'long' && <path d="M32 52c0-20 12-32 28-32s28 12 28 32v44c-8 4-48 4-56 0z" fill={hairColor} />}
        {hair === 'curly' && <circle cx="60" cy="48" r="32" fill={hairColor} />}
        {/* body */}
        <g className="body">
          <path d="M36 98c0-12 10-20 24-20s24 8 24 20v46H36z" fill={topColor} />
          <path d="M36 98c0-12 10-20 24-20s24 8 24 20v46H36z" fill={`url(#coat${uid})`} stroke="none" />
          {top === 'sweater' && (
            <g>
              <rect x="36" y="112" width="48" height="10" fill={light} />
              {[40, 48, 56, 64, 72, 80].map((x) => (
                <path key={x} d={`M${x} 117l3-4 3 4-3 4z`} fill={dark} />
              ))}
              <rect x="36" y="138" width="48" height="6" fill={dark} />
            </g>
          )}
          {top === 'stripes' && [104, 116, 128].map((y) => <rect key={y} x="36" y={y} width="48" height="5" fill={light} />)}
          {top === 'reindeer' && (
            <g>
              <circle cx="60" cy="118" r="9" fill="#8d5a3b" />
              <circle cx="60" cy="123" r="3" fill="#d62f4b" />
              <path d="M53 110l-5-8M50 105l-5 1M67 110l5-8M70 105l5 1" stroke="#5a3825" strokeWidth="2" strokeLinecap="round" />
              <circle cx="57" cy="116" r="1.3" fill="#23170f" />
              <circle cx="63" cy="116" r="1.3" fill="#23170f" />
            </g>
          )}
          {top === 'hoodie' && (
            <g>
              <path d="M44 84c4 8 28 8 32 0" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
              <path d="M48 124h24v12H48z" fill={dark} opacity="0.5" />
              <path d="M56 90v14M64 90v14" stroke={light} strokeWidth="2" strokeLinecap="round" />
            </g>
          )}
        </g>
        {/* arms */}
        <g className="arm arm-l">
          <rect x="24" y="88" width="13" height="44" rx="6.5" fill={topColor} />
          <rect x="23" y="124" width="15" height="5" rx="2.5" fill="#f4efe6" />
          <path d="M24 129h13v8a6.5 6.5 0 0 1-13 0z" fill={mitten} />
        </g>
        <g className="arm arm-r">
          <rect x="83" y="88" width="13" height="44" rx="6.5" fill={topColor} />
          <rect x="82" y="124" width="15" height="5" rx="2.5" fill="#f4efe6" />
          <path d="M83 129h13v8a6.5 6.5 0 0 1-13 0z" fill={mitten} />
        </g>
        {/* neck + head */}
        <rect x="54" y="70" width="12" height="12" fill={shade(skin, -0.15)} />
        <circle cx="36.5" cy="54" r="5" fill={skin} />
        <circle cx="83.5" cy="54" r="5" fill={skin} />
        <circle cx="60" cy="50" r="24" fill={`url(#face${uid})`} />
        <g stroke="none">
          <ellipse cx="51" cy="53" rx="2.7" ry="3.4" fill="#23170f" />
          <ellipse cx="69" cy="53" rx="2.7" ry="3.4" fill="#23170f" />
          <circle cx="52" cy="51.6" r="1.1" fill="#fff" />
          <circle cx="70" cy="51.6" r="1.1" fill="#fff" />
          <circle cx="50.2" cy="54.6" r="0.5" fill="#fff" />
          <circle cx="68.2" cy="54.6" r="0.5" fill="#fff" />
          <ellipse cx="44.5" cy="60.5" rx="4.6" ry="2.8" fill="#e8737f" opacity="0.5" />
          <ellipse cx="75.5" cy="60.5" rx="4.6" ry="2.8" fill="#e8737f" opacity="0.5" />
          <ellipse cx="60" cy="58" rx="2.2" ry="1.6" fill={shade(skin, -0.25)} />
        </g>
        <path d="M47 46.5q4-2.2 8 0M65 46.5q4-2.2 8 0" stroke={shade(hairColor, -0.1)} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M54.5 62.5q5.5 4.5 11 0" stroke="#7a2d2d" strokeWidth="1.8" fill="#c94a55" strokeLinecap="round" />
        {/* front hair */}
        {hair === 'short' && <path d="M36 46c0-16 10-24 24-24s24 8 24 24c-6-6-14-10-24-10s-18 4-24 10z" fill={hairColor} />}
        {hair === 'bob' && <path d="M35 60c-2-24 10-36 25-36s27 12 25 36l-5-1c0-12-6-20-20-20s-20 8-20 20z" fill={hairColor} />}
        {hair === 'long' && <path d="M36 50c0-16 10-26 24-26s24 10 24 26c-8-8-16-12-24-12s-16 4-24 12z" fill={hairColor} />}
        {hair === 'curly' && (
          <g fill={hairColor}>
            {[38, 46, 54, 62, 70, 78].map((x, i) => (
              <circle key={x} cx={x + 2} cy={32 + (i % 2) * 4} r="8" />
            ))}
          </g>
        )}
        {hair === 'bun' && (
          <g fill={hairColor}>
            <circle cx="60" cy="20" r="10" />
            <path d="M36 46c0-16 10-24 24-24s24 8 24 24c-8-6-16-9-24-9s-16 3-24 9z" />
          </g>
        )}
        {/* scarf */}
        {scarf !== 'none' && (
          <g>
            <path d="M42 76c10 6 26 6 36 0v8c-10 6-26 6-36 0z" fill={scarf} />
            <path d="M68 82h9v22h-9z" fill={scarf} />
            <path d="M68 100h9M68 104h9" stroke={shade(scarf, 0.4)} strokeWidth="1.5" />
          </g>
        )}
        {/* hats */}
        {hat === 'beanie' && (
          <g>
            <path d="M34 42c0-16 12-26 26-26s26 10 26 26z" fill={topColor} />
            <rect x="32" y="38" width="56" height="10" rx="5" fill={light} />
            <circle cx="60" cy="14" r="6" fill={light} />
          </g>
        )}
        {hat === 'santa' && (
          <g>
            <path d="M34 40c4-18 20-26 34-22 10 3 16 12 20 28l-8 2c-2-8-6-12-10-14z" fill="#b3122e" />
            <circle cx="90" cy="48" r="6" fill="#fff" />
            <rect x="32" y="36" width="56" height="11" rx="5.5" fill="#fff" />
          </g>
        )}
        {hat === 'earmuffs' && (
          <g>
            <path d="M36 50c0-22 48-22 48 0" stroke="#5a3825" strokeWidth="4" fill="none" />
            <circle cx="36" cy="52" r="8" fill={topColor} />
            <circle cx="84" cy="52" r="8" fill={topColor} />
          </g>
        )}
        {hat === 'antlers' && (
          <g stroke="#8d5a3b" strokeWidth="4" strokeLinecap="round" fill="none">
            <path d="M44 30l-8-18M40 22l-9 2M38 16l-6-4" />
            <path d="M76 30l8-18M80 22l9 2M82 16l6-4" />
            <path d="M40 34c10-6 30-6 40 0" stroke="#5a3825" strokeWidth="3" />
          </g>
        )}
      </g>
    </svg>
  );
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)),
  );
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
