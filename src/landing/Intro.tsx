import { useState } from 'react';
import { startMusic } from '../audio/music';

/**
 * The opening: a present waits on screen. Tap it and it shakes, bursts open,
 * "It's time." rings out, the music starts and you fly into the game. Shown once per visit.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const [opened, setOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const open = () => {
    if (opened) return;
    setOpened(true);
    startMusic();
    sessionStorage.setItem('introSeen', '1');
    setTimeout(() => setLeaving(true), 2900);
    setTimeout(onDone, 3800);
  };

  const word = 'time.'.split('');

  return (
    <div className={`intro ${opened ? 'opened' : 'waiting'} ${leaving ? 'leaving' : ''}`} role="dialog" aria-label="Welcome">
      <div className="intro-glow" />
      <div className="intro-flash" />
      <div className="intro-inner">
        <button className="intro-gift" onClick={open} aria-label="Open the present">
          <svg className="intro-box" viewBox="0 0 120 120" aria-hidden="true">
            <ellipse cx="60" cy="112" rx="40" ry="6" fill="rgba(0,0,0,0.35)" />
            <g className="box-body">
              <rect x="22" y="52" width="76" height="56" rx="4" fill="#b3122e" />
              <rect x="22" y="52" width="76" height="8" fill="rgba(0,0,0,0.15)" />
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
        </button>
        {!opened ? (
          <p className="intro-tap">A present for you. Tap to open it.</p>
        ) : (
          <>
            <p className="intro-small">It's</p>
            <h1 className="intro-big" aria-label="time">
              {word.map((ch, i) => (
                <span key={i} style={{ animationDelay: `${0.5 + i * 0.14}s` }}>
                  {ch}
                </span>
              ))}
            </h1>
            <p className="intro-title">
              Secret Santa, <em>Sorted</em>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
