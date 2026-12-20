/**
 * The cozy room, drawn in SVG (1600 x 900). Every piece of furniture is a door into a feature:
 * wardrobe (avatar), notice board (leaderboard + gift wall), fireplace (Kindness Stocking),
 * tree (your exchanges), desk (write and plan), front door (join), mailbox (letters in and out).
 */
export type Spot = 'wardrobe' | 'board' | 'fireplace' | 'tree' | 'desk' | 'door' | 'mailbox';

export const SPOT_X: Record<Spot, number> = {
  wardrobe: 12.5,
  board: 35,
  fireplace: 35,
  tree: 54,
  desk: 71,
  door: 86,
  mailbox: 93,
};

export const SPOT_LABEL: Record<Spot, string> = {
  wardrobe: 'Wardrobe',
  board: 'Notice board',
  fireplace: 'Kindness Stocking',
  tree: 'My exchanges',
  desk: 'Writing desk',
  door: 'Front door',
  mailbox: 'Mailbox',
};

const LIGHT_COLORS = ['#f2c14e', '#d62f4b', '#5fb49c', '#f7f1e3', '#7aa5e8'];

export default function RoomScene({
  onSpot,
  unread,
  presents,
  highlight,
}: {
  onSpot: (s: Spot) => void;
  unread: number;
  presents: number;
  highlight?: Spot | null;
}) {
  const spot = (s: Spot) => ({
    className: `spot ${highlight === s ? 'hl' : ''}`,
    onClick: () => onSpot(s),
    role: 'button',
    tabIndex: 0,
    'aria-label': SPOT_LABEL[s],
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') onSpot(s);
    },
  });

  return (
    <svg className="room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="wallpaper" width="80" height="80" patternUnits="userSpaceOnUse">
          <rect width="80" height="80" fill="#3a2234" />
          <path d="M40 18l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#5a3550" />
          <circle cx="0" cy="0" r="3" fill="#5a3550" />
          <circle cx="80" cy="80" r="3" fill="#5a3550" />
          <circle cx="80" cy="0" r="3" fill="#5a3550" />
          <circle cx="0" cy="80" r="3" fill="#5a3550" />
        </pattern>
        <pattern id="planks" width="200" height="40" patternUnits="userSpaceOnUse">
          <rect width="200" height="40" fill="#7a4b2e" />
          <path d="M0 39.5h200M120 0v40" stroke="#5e3820" strokeWidth="2" />
          <path d="M20 14c30 3 60-3 90 0" stroke="#8a5836" strokeWidth="2" fill="none" />
        </pattern>
        <pattern id="bricks" width="60" height="30" patternUnits="userSpaceOnUse">
          <rect width="60" height="30" fill="#a65a45" />
          <path d="M0 29h60M0 14h60M30 0v14M0 14v15M60 14v15" stroke="#7d3d2e" strokeWidth="2" />
        </pattern>
        <radialGradient id="fireGlow" cx="50%" cy="80%" r="60%">
          <stop offset="0" stopColor="#ffb35c" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb35c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lampGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1730" />
          <stop offset="1" stopColor="#24457a" />
        </linearGradient>
        <clipPath id="winClip">
          <rect x="1040" y="130" width="200" height="220" rx="6" />
        </clipPath>
      </defs>

      {/* walls and floor */}
      <rect width="1600" height="700" fill="url(#wallpaper)" />
      <rect y="560" width="1600" height="140" fill="#4e2f27" />
      <path d="M0 560h1600" stroke="#2e1a15" strokeWidth="8" />
      {Array.from({ length: 33 }, (_, i) => (
        <path key={i} d={`M${i * 50} 575v110`} stroke="#3e241e" strokeWidth="3" />
      ))}
      <rect y="700" width="1600" height="200" fill="url(#planks)" />
      <path d="M0 700h1600" stroke="#2e1a15" strokeWidth="6" />
      <ellipse cx="800" cy="815" rx="420" ry="62" fill="#8e1a2c" />
      <ellipse cx="800" cy="815" rx="390" ry="50" fill="none" stroke="#f2c14e" strokeWidth="4" strokeDasharray="14 10" />
      <ellipse cx="800" cy="815" rx="300" ry="34" fill="none" stroke="#d62f4b" strokeWidth="3" />

      {/* string of lights along the ceiling */}
      <path d="M0 30 Q200 80 400 30 T800 30 T1200 30 T1600 30" fill="none" stroke="#1c1220" strokeWidth="3" />
      {Array.from({ length: 32 }, (_, i) => {
        const x = 25 + i * 50;
        const t = (x % 400) / 400;
        const y = 30 + 4 * t * (1 - t) * 25 + 6;
        return <ellipse key={i} cx={x} cy={y + 8} rx="7" ry="10" fill={LIGHT_COLORS[i % 5]} className="room-bulb" style={{ animationDelay: `${(i * 0.37) % 2}s` }} />;
      })}

      {/* WARDROBE */}
      <g {...spot('wardrobe')}>
        <rect x="70" y="250" width="260" height="450" rx="10" fill="#8b5a3c" />
        <rect x="58" y="232" width="284" height="30" rx="6" fill="#6e432b" />
        <rect x="88" y="280" width="108" height="390" rx="6" fill="#9c6a48" stroke="#6e432b" strokeWidth="4" />
        <rect x="204" y="280" width="108" height="390" rx="6" fill="#9c6a48" stroke="#6e432b" strokeWidth="4" />
        <circle cx="185" cy="475" r="7" fill="#f2c14e" />
        <circle cx="215" cy="475" r="7" fill="#f2c14e" />
        <path d="M196 300c20 10 30 60 18 120l-14-4c8-40 4-80-4-100z" fill="#1f5c45" />
        <path d="M200 410l14 4M202 396l12 4" stroke="#f2c14e" strokeWidth="3" />
        <rect x="100" y="320" width="84" height="30" rx="4" fill="#f7f1e3" opacity="0.9" />
        <text x="142" y="341" textAnchor="middle" className="room-label">WARDROBE</text>
        <rect x="80" y="690" width="24" height="14" fill="#6e432b" />
        <rect x="296" y="690" width="24" height="14" fill="#6e432b" />
      </g>

      {/* NOTICE BOARD */}
      <g {...spot('board')}>
        <rect x="420" y="100" width="280" height="200" rx="8" fill="#6e432b" />
        <rect x="434" y="114" width="252" height="172" rx="4" fill="#c49a6c" />
        <rect x="452" y="130" width="70" height="56" fill="#f7f1e3" transform="rotate(-4 487 158)" />
        <path d="M466 150h42M466 162h30M466 174h36" stroke="#b3122e" strokeWidth="3" />
        <rect x="540" y="126" width="64" height="64" fill="#fff1cf" transform="rotate(3 572 158)" />
        <path d="M572 140l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="#d9a441" />
        <rect x="618" y="136" width="54" height="70" fill="#e2f1ea" transform="rotate(-2 645 171)" />
        <rect x="626" y="146" width="38" height="30" fill="#8aa7c9" />
        <rect x="470" y="208" width="88" height="62" fill="#f7f1e3" transform="rotate(2 514 239)" />
        <path d="M482 228h60M482 242h48M482 256h54" stroke="#1f5c45" strokeWidth="3" />
        <rect x="580" y="214" width="90" height="56" fill="#fbe4e8" transform="rotate(-3 625 242)" />
        <text x="625" y="247" textAnchor="middle" className="room-label small" transform="rotate(-3 625 242)">TOP SANTAS</text>
        {[[487, 128], [572, 124], [645, 134], [514, 206], [625, 212]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="5" fill={['#b3122e', '#1f5c45', '#284e8f', '#d9a441', '#b3122e'][i]} />
        ))}
      </g>

      {/* FIREPLACE */}
      <g {...spot('fireplace')}>
        <ellipse cx="560" cy="700" rx="260" ry="90" fill="url(#fireGlow)" className="fire-glow" />
        <rect x="400" y="400" width="320" height="300" fill="url(#bricks)" />
        <rect x="380" y="386" width="360" height="28" rx="4" fill="#5a3825" />
        <path d="M470 700v-170a90 90 0 0 1 180 0v170z" fill="#1c1210" />
        <g className="flames">
          <path d="M520 690c-20-30 0-60 10-90 6 30 30 40 20 90z" fill="#d62f4b" />
          <path d="M550 690c-24-40 6-80 22-120 6 40 36 60 18 120z" fill="#f28c38" />
          <path d="M580 690c-14-30 4-50 14-80 8 30 26 50 8 80z" fill="#d62f4b" />
          <path d="M546 690c-8-24 6-40 14-60 6 24 18 36 8 60z" fill="#f2c14e" />
        </g>
        <rect x="500" y="680" width="120" height="16" rx="8" fill="#5a3825" />
        <rect x="514" y="670" width="92" height="14" rx="7" fill="#6e432b" transform="rotate(-6 560 677)" />
        {/* stockings */}
        {[
          { x: 420, c: '#b3122e' },
          { x: 500, c: '#1f5c45' },
          { x: 580, c: '#b3122e' },
          { x: 660, c: '#d9a441' },
        ].map((s, i) => (
          <g key={i} className="stocking" style={{ animationDelay: `${i * 0.4}s`, transformOrigin: `${s.x + 20}px 410px` }}>
            <path d={`M${s.x + 20} 410v14`} stroke="#f7f1e3" strokeWidth="2" />
            <rect x={s.x + 6} y="422" width="32" height="14" rx="3" fill="#f7f1e3" />
            <path d={`M${s.x + 8} 436h28v34l-16 14a9 9 0 0 1-14-12l6-5z`} fill={s.c} />
          </g>
        ))}
        <rect x="408" y="352" width="40" height="34" rx="4" fill="#f7f1e3" />
        <path d="M428 352v-12" stroke="#5a3825" strokeWidth="2" />
        <path d="M428 340c-4-6 4-10 0-16 6 4 6 12 0 16z" fill="#f2c14e" className="candle" />
      </g>

      {/* TREE */}
      <g {...spot('tree')}>
        <rect x="848" y="640" width="24" height="50" fill="#5a3825" />
        <path d="M860 220l120 170h-50l90 130h-60l90 130H720l90-130h-60l90-130h-50z" fill="#1f5c45" />
        <path d="M860 220l60 85-40 0z M860 390l-50 0 30 0z" fill="#2f8a67" opacity="0.6" />
        <path d="M770 390c50 30 130 30 180 0M760 520c60 36 160 36 220 0" stroke="#f2c14e" strokeWidth="3" fill="none" opacity="0.8" />
        {[
          [830, 330], [895, 350], [800, 450], [860, 470], [925, 440], [780, 590], [850, 610], [940, 580], [990, 620], [730, 620],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 11 : 8} fill={['#b3122e', '#d9a441', '#284e8f', '#f7f1e3'][i % 4]} className="room-bulb" style={{ animationDelay: `${i * 0.3}s` }} />
        ))}
        <path d="M860 186l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z" fill="#f2c14e" className="star" />
        {/* presents: one per exchange */}
        {Array.from({ length: Math.min(Math.max(presents, 1), 5) }, (_, i) => {
          const x = 740 + i * 64;
          const w = 50 + (i % 2) * 10;
          const h = 40 + (i % 3) * 10;
          const c = ['#b3122e', '#284e8f', '#d9a441', '#1f5c45', '#d62f4b'][i % 5];
          return (
            <g key={i}>
              <rect x={x} y={700 - h} width={w} height={h} rx="3" fill={c} />
              <rect x={x + w / 2 - 5} y={700 - h} width="10" height={h} fill={c === '#d9a441' ? '#b3122e' : '#f2c14e'} />
              <path d={`M${x + w / 2} ${700 - h}c-10-14-22-8-14 0zM${x + w / 2} ${700 - h}c10-14 22-8 14 0z`} fill={c === '#d9a441' ? '#b3122e' : '#f2c14e'} />
            </g>
          );
        })}
      </g>

      {/* WINDOW */}
      <g>
        <rect x="1028" y="118" width="224" height="244" rx="10" fill="#f7f1e3" />
        <rect x="1040" y="130" width="200" height="220" rx="6" fill="url(#night)" />
        <g clipPath="url(#winClip)">
          <circle cx="1190" cy="170" r="18" fill="#fff3d6" />
          <path d="M1040 330c40-30 80-30 120-10s60 10 80 0v30h-200z" fill="#e9f0ff" />
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={1045 + ((i * 37) % 190)} cy={130} r={1.5 + (i % 3)} fill="#fff" className="win-snow" style={{ animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 4)}s` }} />
          ))}
        </g>
        <path d="M1140 130v220M1040 240h200" stroke="#f7f1e3" strokeWidth="8" />
        <rect x="1020" y="356" width="240" height="14" rx="4" fill="#e0d3b8" />
        <path d="M1030 118c30 20 60 20 90 0s60-20 120 0" stroke="#1f5c45" strokeWidth="10" fill="none" />
      </g>

      {/* DESK */}
      <g {...spot('desk')}>
        <ellipse cx="1110" cy="470" rx="140" ry="90" fill="url(#lampGlow)" className="lamp-glow" />
        <rect x="990" y="520" width="300" height="24" rx="6" fill="#6e432b" />
        <rect x="1004" y="544" width="20" height="156" fill="#5a3825" />
        <rect x="1256" y="544" width="20" height="156" fill="#5a3825" />
        <rect x="1150" y="544" width="110" height="80" fill="#5a3825" />
        <rect x="1160" y="556" width="90" height="24" rx="3" fill="#6e432b" />
        <circle cx="1205" cy="568" r="4" fill="#f2c14e" />
        {/* lamp */}
        <path d="M1060 520h40l-8-10h-24z" fill="#284e8f" />
        <path d="M1080 510v-50" stroke="#284e8f" strokeWidth="5" />
        <path d="M1050 470l30-30 30 30z" fill="#d9a441" />
        {/* letter + quill */}
        <rect x="1130" y="500" width="80" height="22" fill="#f7f1e3" transform="rotate(-6 1170 511)" />
        <path d="M1150 506h44" stroke="#b3122e" strokeWidth="2" transform="rotate(-6 1170 511)" />
        <path d="M1218 520c10-30 30-50 50-60-6 20-24 44-46 60z" fill="#f7f1e3" />
        <path d="M1218 520l40-50" stroke="#c9b8a0" strokeWidth="2" />
        {/* mug with steam */}
        <rect x="1236" y="494" width="26" height="28" rx="4" fill="#b3122e" />
        <path d="M1262 500c10 0 10 16 0 16" stroke="#b3122e" strokeWidth="4" fill="none" />
        <path d="M1244 486c-6-8 6-12 0-20M1254 486c-6-8 6-12 0-20" stroke="#f7f1e3" strokeWidth="2" fill="none" className="steam" />
        {/* chair */}
        <rect x="1040" y="590" width="90" height="16" rx="5" fill="#8b5a3c" />
        <rect x="1044" y="606" width="12" height="94" fill="#6e432b" />
        <rect x="1114" y="606" width="12" height="94" fill="#6e432b" />
        <rect x="1110" y="480" width="16" height="116" rx="4" fill="#6e432b" />
      </g>

      {/* DOOR */}
      <g {...spot('door')}>
        <rect x="1312" y="260" width="164" height="440" rx="8" fill="#5a3825" />
        <rect x="1326" y="274" width="136" height="426" rx="4" fill="#1f5c45" />
        <rect x="1344" y="300" width="100" height="150" rx="4" fill="#2f6e55" />
        <rect x="1344" y="480" width="100" height="190" rx="4" fill="#2f6e55" />
        <circle cx="1446" cy="480" r="8" fill="#f2c14e" />
        <circle cx="1394" cy="360" r="40" fill="none" stroke="#2f8a67" strokeWidth="16" />
        <circle cx="1394" cy="360" r="40" fill="none" stroke="#1f5c45" strokeWidth="4" strokeDasharray="6 8" />
        <path d="M1384 398l10 14 10-14z" fill="#b3122e" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={1394 + Math.cos(i) * 40} cy={360 + Math.sin(i) * 40} r="5" fill="#b3122e" />
        ))}
        <rect x="1300" y="690" width="188" height="12" fill="#3e241e" />
      </g>

      {/* MAILBOX */}
      <g {...spot('mailbox')} className={`spot mailbox ${unread ? 'has-mail' : ''} ${highlight === 'mailbox' ? 'hl' : ''}`}>
        <rect x="1505" y="520" width="16" height="180" fill="#3e241e" />
        <path d="M1480 430a33 33 0 0 1 66 0v100h-66z" fill="#b3122e" />
        <rect x="1476" y="520" width="74" height="14" rx="3" fill="#8e0f24" />
        <rect x="1492" y="452" width="42" height="7" rx="3" fill="#23170f" />
        <text x="1513" y="490" textAnchor="middle" className="room-label small light">POST</text>
        <g className="flag">
          <rect x="1546" y="412" width="6" height="60" fill="#3e241e" />
          <rect x="1552" y="412" width="30" height="20" fill={unread ? '#f2c14e' : '#8e6a2c'} />
        </g>
        {unread > 0 && (
          <g className="mail-peek">
            <rect x="1494" y="436" width="38" height="22" fill="#f7f1e3" />
            <path d="M1494 436l19 12 19-12" stroke="#b3122e" strokeWidth="2" fill="none" />
          </g>
        )}
        {unread > 0 && (
          <g>
            <circle cx="1540" cy="404" r="18" fill="#f2c14e" stroke="#23170f" strokeWidth="2" />
            <text x="1540" y="411" textAnchor="middle" className="badge-num">{unread}</text>
          </g>
        )}
      </g>
    </svg>
  );
}
