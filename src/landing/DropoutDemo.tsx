import { useEffect, useState } from 'react';
import { useInView } from '../ui/Reveal';

/**
 * A looping picture of the hard part: five friends in five cities, a couple who must not
 * draw each other, and what happens when someone drops out (one arrow moves, nothing else).
 */
const PEOPLE = [
  { name: 'Riya', city: 'Pune' },
  { name: 'Meera', city: 'Delhi' },
  { name: 'Kabir', city: 'Mumbai' },
  { name: 'Arjun', city: 'Bengaluru' },
  { name: 'Sana', city: 'Kolkata' },
];
const CX = 200;
const CY = 165;
const R = 120;
const NODE = 30;

const pos = PEOPLE.map((_, i) => {
  const a = -Math.PI / 2 + (i / PEOPLE.length) * Math.PI * 2;
  return { x: CX + Math.cos(a) * R, y: CY + Math.sin(a) * R };
});

function arrow(from: number, to: number, bend = 0.18) {
  const a = pos[from];
  const b = pos[to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const sx = a.x + ux * (NODE + 4);
  const sy = a.y + uy * (NODE + 4);
  const ex = b.x - ux * (NODE + 10);
  const ey = b.y - uy * (NODE + 10);
  // bend outward, away from the centre
  const mx = (sx + ex) / 2 - uy * len * bend;
  const my = (sy + ey) / 2 + ux * len * bend;
  return `M${sx},${sy} Q${mx},${my} ${ex},${ey}`;
}

const CAPTIONS = [
  'Names drawn. Arjun and Meera are a couple, so they never get each other.',
  'Sana can’t make it this year.',
  'One arrow moves. Arjun now buys for Riya. Everyone else keeps their match, and nobody sees the list.',
];

export default function DropoutDemo() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!inView) return;
    setStep(0);
    const id = setInterval(() => setStep((s) => (s + 1) % 3), 3200);
    return () => clearInterval(id);
  }, [inView]);

  // cycle: Riya -> Meera -> Kabir -> Arjun -> Sana -> Riya
  const links: { from: number; to: number; gone?: boolean; fresh?: boolean }[] = [
    { from: 0, to: 1 },
    { from: 1, to: 2 },
    { from: 2, to: 3 },
    { from: 3, to: 4, gone: step >= 1 },
    { from: 4, to: 0, gone: step >= 1 },
  ];

  return (
    <div className="demo" ref={ref}>
      <svg viewBox="0 0 400 330" className={`demo-svg step-${step}`} role="img" aria-label={CAPTIONS[step]}>
        <defs>
          <marker id="tip" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
          </marker>
        </defs>
        {/* the couple */}
        <line x1={pos[1].x} y1={pos[1].y} x2={pos[3].x} y2={pos[3].y} className="couple" />
        <g transform={`translate(${(pos[1].x + pos[3].x) / 2} ${(pos[1].y + pos[3].y) / 2})`} className="couple-badge">
          <rect x="-34" y="-11" width="68" height="22" rx="11" />
          <text y="4" textAnchor="middle">off-limits</text>
        </g>
        {links.map((l, i) => (
          <path key={i} d={arrow(l.from, l.to)} className={`link ${l.gone ? 'gone' : ''}`} markerEnd="url(#tip)" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
        {step === 2 && <path d={arrow(3, 0, -0.05)} className="link fresh" markerEnd="url(#tip)" />}
        {PEOPLE.map((p, i) => (
          <g key={p.name} transform={`translate(${pos[i].x} ${pos[i].y})`} className={`node ${i === 4 && step >= 1 ? 'left' : ''} ${i === 3 && step === 2 ? 'changed' : ''}`}>
            <circle r={NODE} />
            <circle r={NODE - 5} className="inner" />
            <text y="-2" textAnchor="middle" className="n">{p.name}</text>
            <text y="11" textAnchor="middle" className="c">{p.city}</text>
          </g>
        ))}
      </svg>
      <p className="demo-caption" aria-live="polite">
        <span className="demo-step">{step + 1}/3</span> {CAPTIONS[step]}
      </p>
    </div>
  );
}
