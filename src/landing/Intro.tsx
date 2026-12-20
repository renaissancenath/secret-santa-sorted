import { useEffect, useState } from 'react';
import { startMusic } from '../audio/music';

/**
 * The opening curtain: "It's time." rings in letter by letter, a present shakes and bursts open,
 * and you choose to come in with music or quietly. Shown once per visit.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 2600);
    return () => clearTimeout(t);
  }, []);

  const enter = (withMusic: boolean) => {
    if (withMusic) startMusic();
    setLeaving(true);
    sessionStorage.setItem('introSeen', '1');
    setTimeout(onDone, 900);
  };

  const word = 'time.'.split('');

  return (
    <div className={`intro ${leaving ? 'leaving' : ''}`} role="dialog" aria-label="Welcome">
      <div className="intro-glow" />
      <div className="intro-inner">
        <p className="intro-small">It's</p>
        <h1 className="intro-big" aria-label="time">
          {word.map((ch, i) => (
            <span key={i} style={{ animationDelay: `${0.5 + i * 0.16}s` }}>
              {ch}
            </span>
          ))}
        </h1>
        <svg className="intro-box" viewBox="0 0 120 120" aria-hidden="true">
          <g className="box-body">
            <rect x="22" y="52" width="76" height="56" rx="4" fill="#b3122e" />
            <rect x="54" y="52" width="12" height="56" fill="#f2c14e" />
          </g>
          <g className="box-lid">
            <rect x="16" y="38" width="88" height="16" rx="3" fill="#d62f4b" />
            <rect x="54" y="38" width="12" height="16" fill="#f2c14e" />
            <path d="M60 38 C48 18 30 22 36 32 C40 38 54 38 60 38 Z M60 38 C72 18 90 22 84 32 C80 38 66 38 60 38 Z" fill="#f2c14e" />
          </g>
          <g className="box-sparks" stroke="#f2c14e" strokeWidth="2.5" strokeLinecap="round">
            <path d="M60 22 V8 M34 30 L24 20 M86 30 L96 20 M22 50 H8 M98 50 H112" />
          </g>
        </svg>
        <p className="intro-title">
          Secret Santa, <em>Sorted</em>
        </p>
        <div className={`intro-actions ${ready ? 'show' : ''}`}>
          <button className="btn gold" onClick={() => enter(true)}>
            Come in, with music
          </button>
          <button className="btn ghost-light" onClick={() => enter(false)}>
            Come in quietly
          </button>
        </div>
      </div>
    </div>
  );
}
