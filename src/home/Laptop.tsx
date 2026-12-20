import { useEffect, useRef, useState, type ReactNode } from 'react';
import { uploadData } from 'aws-amplify/storage';
import { api, askJingleWithSource, type DeedPost, type HomeData } from '../api';
import { compress, ProofPhoto } from './Photos';
import Avatar from './Avatar';
import { Door, Envelope, Gift, Hat, Hearts, Plus, Snowflake, Tree } from '../ui/Icons';
import { playChime } from '../audio/music';

export type LaptopTab = 'letters' | 'exchanges' | 'join' | 'top' | 'deeds' | 'games' | 'browser';

type App = { id: LaptopTab; label: string; icon: ReactNode; color: string; words: string };
const APPS: App[] = [
  { id: 'letters', label: 'Santa Desk', icon: <Envelope size={30} />, color: '#b3122e', words: 'letter wishlist wish address seal santa send gift photo budget start new exchange create' },
  { id: 'exchanges', label: 'My Exchanges', icon: <Tree size={30} />, color: '#1f5c45', words: 'exchange group draw members invite code organiser dropout reveal tree off-limits pairs' },
  { id: 'join', label: 'Join', icon: <Door size={30} />, color: '#2c4f7a', words: 'join code invite friend six letter' },
  { id: 'top', label: 'Top Santas', icon: <Hat size={30} />, color: '#8a5a2b', words: 'leaderboard points level rank top santas score' },
  { id: 'deeds', label: 'Good Deeds', icon: <Hearts size={30} />, color: '#c2410c', words: 'good deeds kindness memory photo proof donate blanket help' },
  { id: 'games', label: 'Sleigh Catch', icon: <Gift size={30} />, color: '#6d28d9', words: 'game play sleigh catch presents fun' },
  { id: 'browser', label: 'Sleigh Browser', icon: <Snowflake size={30} />, color: '#0e7490', words: 'browser search web ask jingle help question' },
];
const appOf = (id: LaptopTab) => APPS.find((a) => a.id === id)!;

/** The laptop on the desk: a tiny festive operating system with a desktop, apps in windows and a browser. */
export default function Laptop({ tab, setTab, children, home }: { tab: LaptopTab | null; setTab: (t: LaptopTab | null) => void; children: ReactNode; home: HomeData }) {
  const [clock, setClock] = useState(() => new Date());
  const [start, setStart] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const open = (id: LaptopTab) => {
    setStart(false);
    setTab(id);
  };
  const app = tab ? appOf(tab) : null;
  return (
    <div className="laptop-os desk-os" onClick={() => start && setStart(false)}>
      <div className="os-desktop">
        <div className="os-wall-title">
          <b>SantaOS</b>
          <span>Welcome home, {home.profile?.name ?? 'elf'}</span>
        </div>
        <div className="os-icons">
          {APPS.map((a) => (
            <button key={a.id} className="os-icon" onDoubleClick={() => open(a.id)} onClick={() => open(a.id)}>
              <span className="os-icon-art" style={{ background: a.color }}>{a.icon}</span>
              <span className="os-icon-label">{a.label}</span>
            </button>
          ))}
        </div>
        {app && (
          <section className="os-app" key={app.id}>
            <header className="os-titlebar">
              <span className="os-title-icon" style={{ background: app.color }}>{app.icon}</span>
              <b>{app.label}</b>
              <span className="os-title-spacer" />
              <button className="os-wbtn" aria-label="Minimise" onClick={() => setTab(null)}>_</button>
              <button className="os-wbtn close" aria-label="Close" onClick={() => setTab(null)}>x</button>
            </header>
            <div className="os-window">{app.id === 'browser' ? <Browser open={open} /> : children}</div>
          </section>
        )}
      </div>
      {start && (
        <div className="os-start" onClick={(e) => e.stopPropagation()}>
          <p className="os-start-head">{home.profile?.name ?? 'Elf'} · {home.profile?.city ?? 'North Pole'}</p>
          {APPS.map((a) => (
            <button key={a.id} onClick={() => open(a.id)}>
              <span className="os-title-icon" style={{ background: a.color }}>{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
      )}
      <footer className="os-taskbar">
        <button className={`os-start-btn ${start ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); setStart((x) => !x); }}>
          <Snowflake size={18} /> Start
        </button>
        <div className="os-tasks">
          {APPS.map((a) => (
            <button key={a.id} className={`os-task ${tab === a.id ? 'on' : ''}`} title={a.label} onClick={() => (tab === a.id ? setTab(null) : open(a.id))} style={{ color: a.color }}>
              {a.icon}
            </button>
          ))}
        </div>
        <span className="os-clock">
          {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          <small>{clock.toLocaleDateString([], { day: 'numeric', month: 'short' })}</small>
        </span>
      </footer>
    </div>
  );
}

/** Sleigh Browser: search the house's apps, and ask Jingle (Amazon Bedrock) anything about the exchange. */
function Browser({ open }: { open: (id: LaptopTab) => void }) {
  const [q, setQ] = useState('');
  const [searched, setSearched] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [fromAi, setFromAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const search = async (text: string) => {
    const t = text.trim();
    if (!t) return;
    setSearched(t);
    setAnswer(null);
    setBusy(true);
    try {
      const out = await askJingleWithSource([{ role: 'user', text: t }]);
      setFromAi(out.source === 'bedrock');
      setAnswer(out.reply);
    } finally {
      setBusy(false);
    }
  };
  const words = searched.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const hits = APPS.filter((a) => a.id !== 'browser' && words.some((w) => a.words.includes(w) || a.label.toLowerCase().includes(w)));
  return (
    <div className="browser">
      <div className="browser-bar">
        <span className="dots"><i /><i /><i /></span>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <input value={searched ? `snowgle.north/search?q=${encodeURIComponent(searched)}` : 'snowgle.north'} readOnly tabIndex={-1} />
        </form>
      </div>
      <div className="browser-page">
        <h2 className="snowgle">
          <span>S</span><span>n</span><span>o</span><span>w</span><span>g</span><span>l</span><span>e</span>
        </h2>
        <form
          className="snowgle-box"
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything about your Secret Santa" maxLength={300} />
          <button className="btn" disabled={busy || !q.trim()}>{busy ? 'Searching…' : 'Search'}</button>
        </form>
        {!searched && (
          <div className="snowgle-try">
            {['How does the draw work?', 'What if someone drops out?', 'How do I earn points?', 'Gift ideas under 500'].map((x) => (
              <button key={x} onClick={() => { setQ(x); search(x); }}>{x}</button>
            ))}
          </div>
        )}
        {searched && (
          <div className="snowgle-results">
            {busy && <p className="hint">Jingle is thinking…</p>}
            {answer && (
              <article className="snowgle-answer">
                <small>{fromAi ? 'Answer from Jingle, powered by Amazon Bedrock' : "Jingle's quick answer"}</small>
                <p>{answer}</p>
              </article>
            )}
            {hits.map((a) => (
              <button key={a.id} className="snowgle-hit" onClick={() => open(a.id)}>
                <small>santaos://{a.id}</small>
                <b>{a.label}</b>
                <span>Open {a.label} on this laptop</span>
              </button>
            ))}
          </div>
        )}
      </div>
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
