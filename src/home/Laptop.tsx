import { useEffect, useRef, useState, type ReactNode } from 'react';
import { uploadData } from 'aws-amplify/storage';
import { api, type DeedPost, type HomeData } from '../api';
import { compress, ProofPhoto } from './Photos';
import Avatar from './Avatar';
import { Plus } from '../ui/Icons';
import { playChime } from '../audio/music';

export type LaptopTab = 'letters' | 'exchanges' | 'join' | 'top' | 'deeds' | 'games';

const TABS: { id: LaptopTab; label: string }[] = [
  { id: 'letters', label: 'Santa Desk' },
  { id: 'exchanges', label: 'My exchanges' },
  { id: 'join', label: 'Join with a code' },
  { id: 'top', label: 'Top Santas' },
  { id: 'deeds', label: 'Good Deeds' },
  { id: 'games', label: 'Games' },
];

/** The laptop on the desk: a tiny festive operating system. */
export default function Laptop({ tab, setTab, children, home }: { tab: LaptopTab; setTab: (t: LaptopTab) => void; children: ReactNode; home: HomeData }) {
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 20000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="laptop-os">
      <div className="os-bar">
        <span className="os-logo">SantaOS</span>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <span className="os-clock">
          {home.profile?.name ?? 'Elf'} · {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
      <div className="os-window">{children}</div>
    </div>
  );
}

/* ---------------- Good Deeds: a wall of kindness from around the world ---------------- */
export function GoodDeeds({ onPosted }: { onPosted: (points: number) => void }) {
  const [data, setData] = useState<{ deeds: DeedPost[]; totalDeeds: number } | null>(null);
  const [kind, setKind] = useState<'deed' | 'memory'>('deed');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const load = () => api.deeds().then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const post = async () => {
    setBusy(true);
    setError('');
    try {
      let photoKey: string | undefined;
      if (file) {
        const blob = await compress(file);
        photoKey = `deeds/${crypto.randomUUID()}.jpg`;
        await uploadData({ path: photoKey, data: blob, options: { contentType: 'image/jpeg' } }).result;
      }
      const r = await api.postDeed({ kind, text, photoKey });
      setText('');
      setFile(null);
      setPreview(null);
      onPosted(r.points);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="deeds">
      <header className="deeds-head">
        <div>
          <h3>Good Deeds this Christmas</h3>
          <p>Gave a blanket, cooked for a shelter, helped a neighbour? Post it with a photo and spread the warmth. Or share a happy winter memory.</p>
        </div>
        <div className="deeds-count">
          <b>{data?.totalDeeds ?? 0}</b>
          <small>good deeds so far</small>
        </div>
      </header>
      <div className="deed-form">
        <div className="seg">
          <button className={kind === 'deed' ? 'on' : ''} onClick={() => setKind('deed')}>A good deed (+15)</button>
          <button className={kind === 'memory' ? 'on' : ''} onClick={() => setKind('memory')}>A happy memory (+5)</button>
        </div>
        <div className="deed-row">
          <button type="button" className={`photo-drop small ${preview ? 'has' : ''}`} onClick={() => input.current?.click()}>
            {preview ? <img src={preview} alt="Your photo" /> : (<><Plus size={22} /><span>{kind === 'deed' ? 'Photo proof' : 'Your photo'}</span></>)}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && f.type.startsWith('image/')) {
                setFile(f);
                setPreview(URL.createObjectURL(f));
              }
            }}
          />
          <textarea
            value={text}
            maxLength={400}
            onChange={(e) => setText(e.target.value)}
            placeholder={kind === 'deed' ? 'Handed out 20 blankets near the station with my brother.' : 'First snow in Shimla with the whole family.'}
          />
          <button className="btn" disabled={busy || !text.trim() || !file} onClick={post}>
            {busy ? 'Posting…' : 'Post'}
          </button>
        </div>
        <p className="hint">A real photo is needed for every post, up to 3 posts a day. Anything that looks fake can be reported, and 3 reports take it down.</p>
        {error && <p className="error">{error}</p>}
      </div>
      {!data ? (
        <p className="hint">Loading the wall…</p>
      ) : data.deeds.length === 0 ? (
        <p className="empty-note">Be the first to post a good deed this Christmas.</p>
      ) : (
        <ul className="deed-wall">
          {data.deeds.map((d) => (
            <li key={d.id} className={d.kind}>
              {d.photoKey && <ProofPhoto path={d.photoKey} alt={d.text} />}
              <div className="deed-body">
                <div className="deed-who">
                  <span className="mini">
                    <Avatar look={d.avatar as never} size={26} />
                  </span>
                  <span>
                    <strong>{d.name}</strong>
                    <small>{d.city} · {d.kind === 'deed' ? 'good deed' : 'memory'}</small>
                  </span>
                </div>
                <p>{d.text}</p>
                <button
                  className={`cheer ${d.cheered ? 'on' : ''}`}
                  disabled={d.cheered || d.mine}
                  onClick={async () => {
                    const r = await api.cheerDeed(d.id, d.createdAt).catch((e) => { setError((e as Error).message); return null; });
                    if (!r) return;
                    playChime();
                    setData((x) => x && { ...x, deeds: x.deeds.map((y) => (y.id === d.id ? { ...y, cheers: r.cheers, cheered: true } : y)) });
                  }}
                >
                  Cheer {d.cheers > 0 && <b>{d.cheers}</b>}
                </button>
                {!d.mine && (
                  <button
                    className="report"
                    disabled={d.reported}
                    title="Report a fake or unkind post"
                    onClick={async () => {
                      try {
                        const r = await api.reportDeed(d.id, d.createdAt);
                        setData((x) => x && {
                          ...x,
                          deeds: r.hidden ? x.deeds.filter((y) => y.id !== d.id) : x.deeds.map((y) => (y.id === d.id ? { ...y, reported: true } : y)),
                        });
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    {d.reported ? 'Reported' : 'Report'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Games: Sleigh Catch ---------------- */
export function SleighCatch() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'ready' | 'play' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('sleighBest') || 0));

  useEffect(() => {
    if (state !== 'play') return;
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const W = c.width;
    const H = c.height;
    let x = W / 2;
    let target = W / 2;
    let pts = 0;
    let lives = 3;
    let t0 = performance.now();
    let last = t0;
    let spawn = 0;
    type Item = { x: number; y: number; v: number; bad: boolean; c: string };
    const items: Item[] = [];
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      keys.add(e.key);
      if (e.key.startsWith('Arrow') || e.key === 'a' || e.key === 'd') e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key);
    // offsetX is in the canvas's own space, so this stays right even when the
    // laptop screen is tilted in 3D
    const pm = (e: PointerEvent) => {
      target = (e.offsetX / (c.clientWidth || W)) * W;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    c.addEventListener('pointermove', pm);
    c.addEventListener('pointerdown', pm);
    c.focus();
    const cols = ['#d62f4b', '#1f8a5b', '#e9b949', '#4f86d9'];
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = (now - t0) / 1000;
      if (keys.has('ArrowLeft') || keys.has('a')) target = x - 40;
      if (keys.has('ArrowRight') || keys.has('d')) target = x + 40;
      x += (Math.max(40, Math.min(W - 40, target)) - x) * Math.min(1, dt * 12);
      spawn -= dt;
      if (spawn <= 0) {
        spawn = Math.max(0.28, 0.8 - elapsed * 0.015);
        const bad = Math.random() < 0.22;
        items.push({ x: 20 + Math.random() * (W - 40), y: -20, v: 140 + elapsed * 6 + Math.random() * 80, bad, c: cols[Math.floor(Math.random() * 4)] });
      }
      // draw
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0b1634');
      sky.addColorStop(1, '#2b4b7e');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#eef3fb';
      g.fillRect(0, H - 24, W, 24);
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.v * dt;
        if (it.bad) {
          g.fillStyle = '#3b3b46';
          g.beginPath();
          g.arc(it.x, it.y, 13, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#6b6b78';
          g.fillRect(it.x - 4, it.y - 4, 5, 5);
        } else {
          g.fillStyle = it.c;
          g.fillRect(it.x - 13, it.y - 13, 26, 26);
          g.fillStyle = '#f7e7b0';
          g.fillRect(it.x - 3, it.y - 13, 6, 26);
          g.fillRect(it.x - 13, it.y - 3, 26, 6);
        }
        const caught = it.y > H - 64 && it.y < H - 30 && Math.abs(it.x - x) < 46;
        if (caught) {
          items.splice(i, 1);
          if (it.bad) lives--;
          else pts++;
          setScore(pts);
        } else if (it.y > H) {
          items.splice(i, 1);
          if (!it.bad) lives--;
        }
      }
      // sleigh
      g.fillStyle = '#b3122e';
      g.beginPath();
      g.moveTo(x - 44, H - 58);
      g.lineTo(x + 36, H - 58);
      g.quadraticCurveTo(x + 50, H - 58, x + 46, H - 40);
      g.lineTo(x - 40, H - 40);
      g.closePath();
      g.fill();
      g.strokeStyle = '#e9b949';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x - 46, H - 32);
      g.lineTo(x + 40, H - 32);
      g.quadraticCurveTo(x + 56, H - 32, x + 52, H - 44);
      g.stroke();
      g.fillStyle = '#fff4dc';
      g.font = '600 18px Bricolage Grotesque, sans-serif';
      g.fillText(`Gifts ${pts}`, 14, 26);
      g.fillText(`Lives ${'●'.repeat(Math.max(0, lives))}`, W - 120, 26);
      if (lives <= 0) {
        setState('over');
        setBest((b) => {
          const nb = Math.max(b, pts);
          localStorage.setItem('sleighBest', String(nb));
          return nb;
        });
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      c.removeEventListener('pointermove', pm);
      c.removeEventListener('pointerdown', pm);
    };
  }, [state]);

  return (
    <div className="game">
      <div className="game-head">
        <h3>Sleigh Catch</h3>
        <p>Catch the presents, dodge the coal. Move with the mouse, your finger or the arrow keys. Best: <b>{best}</b></p>
      </div>
      <div className="game-stage">
        <canvas ref={canvas} width={760} height={380} />
        {state !== 'play' && (
          <div className="game-over">
            {state === 'over' && <p>You caught <b>{score}</b> presents.</p>}
            <button
              className="btn"
              onClick={() => {
                setScore(0);
                setState('play');
              }}
            >
              {state === 'over' ? 'Play again' : 'Start'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
