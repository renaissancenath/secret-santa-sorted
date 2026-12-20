import { useEffect, useRef, useState } from 'react';
import { uploadData } from 'aws-amplify/storage';
import { api, type GiftPost, type PledgeItem, type SocialAction, type WorldKindness } from '../api';
import { ITEMS } from '../GroupPage';
import { compress, ProofPhoto } from './Photos';
import SocialBar from '../ui/Social';
import { Parcel, Stocking, pledgeIcons } from '../ui/Icons';

/**
 * One Kindness Stocking for everyone who plays, wherever they are. Every handover comes
 * with a photo and the giver's city, and anyone can like, comment on or report it.
 */
export function WorldStocking({ onChange, toast }: { onChange: () => void; toast: (t: string) => void }) {
  const [k, setK] = useState<WorldKindness | null>(null);
  const [tab, setTab] = useState<'all' | 'forMe'>('all');
  const [qty, setQty] = useState(1);
  const [pending, setPending] = useState<PledgeItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const load = () => api.worldKindness().then(setK).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  if (!k) return error ? <p className="error">{error}</p> : <div className="loader"><Stocking size={40} /></div>;
  const pct = Math.min(100, Math.round((k.total / (k.goal || 1)) * 100));
  const level = 150 - (Math.max(pct, 2) / 100) * 122;
  const shown =
    tab === 'all'
      ? k.recent
      : k.recent.filter((p) => p.mine && (p.cheers - (p.cheered ? 1 : 0) > 0 || p.comments.some((c) => !c.mine)));
  const act = (id: string) => async (a: SocialAction) => {
    await api.worldKindnessAct(id, a);
    load();
    onChange();
  };

  return (
    <section className="paper kindness">
      <div className="stocking-art" aria-label={`${k.total} of ${k.goal} things handed over`}>
        <svg viewBox="0 0 120 170">
          <defs>
            <clipPath id="sock-world">
              <path d="M30 28h52v70l-38 34a20 20 0 0 1-28-28l14-12z" />
            </clipPath>
          </defs>
          <path d="M30 28h52v70l-38 34a20 20 0 0 1-28-28l14-12z" fill="#f7f1e3" stroke="#b3122e" strokeWidth="3" />
          <g clipPath="url(#sock-world)">
            <rect x="0" y={level} width="120" height="160" fill="#b3122e" className="fill" />
            <path d={`M-30 ${level} q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 v6 h-150z`} fill="#d62f4b" className="wave" />
          </g>
          <rect x="24" y="10" width="64" height="22" rx="6" fill="#fff" stroke="#b3122e" strokeWidth="3" />
        </svg>
        <b>{pct}%</b>
      </div>
      <div className="kindness-body">
        <p className="cause">One stocking for the whole world: {k.cause.toLowerCase()}.</p>
        <p className="tally">
          <b>{k.total}</b> of {k.goal} things handed over, with photo proof{k.cities.length ? `, from ${k.cities.length} ${k.cities.length === 1 ? 'city' : 'cities'}` : ''}
        </p>
        <div className="pledge-grid">
          {ITEMS.map((it) => {
            const I = pledgeIcons[it.id];
            return (
              <button key={it.id} className="pledge" disabled={uploading} onClick={() => { setPending(it.id); photoInput.current?.click(); }}>
                <I size={30} />
                <span>{it.label}</span>
                {k.totals[it.id] ? <b>{k.totals[it.id]}</b> : null}
              </button>
            );
          })}
        </div>
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f || !f.type.startsWith('image/') || !pending) return;
            setUploading(true);
            setError('');
            try {
              const blob = await compress(f);
              const key = `deeds/${crypto.randomUUID()}.jpg`;
              await uploadData({ path: key, data: blob, options: { contentType: 'image/jpeg' } }).result;
              const r = await api.worldPledge({ item: pending, qty, photoKey: key });
              toast(`Handover added. Thank you. +${r.points} points`);
              load();
              onChange();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setUploading(false);
              setPending(null);
            }
          }}
        />
        <label className="qty">
          How many?
          <input type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(50, Number(e.target.value))))} />
        </label>
        {uploading && <p className="hint">Uploading your photo…</p>}
        {error && <p className="error">{error}</p>}
        <div className="kind-feed">
          <div className="tabs-row">
            <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Everyone</button>
            <button className={tab === 'forMe' ? 'on' : ''} onClick={() => setTab('forMe')}>Done for me</button>
          </div>
          {shown.length === 0 ? (
            <p className="empty-note">
              {tab === 'all' ? 'Nothing here yet. Tap what you gave and add a photo to be the first.' : 'When people like or comment on your handovers, it shows up here.'}
            </p>
          ) : (
            <ul className="recent proofs">
              {shown.map((p) => (
                <li key={p.id} className="done">
                  {p.proofKey && <ProofPhoto path={p.proofKey} alt={`${p.name} handing over ${p.item}`} />}
                  <div className="feed-body">
                    <span>
                      <b>{p.mine ? 'You' : p.name}</b>
                      {p.city ? <span className="city"> · {p.city}</span> : null} gave {p.qty} × {ITEMS.find((x) => x.id === p.item)?.label.toLowerCase()}{' '}
                      <em className="ok">handed over</em>
                    </span>
                    <SocialBar item={p} mine={p.mine} act={act(p.id)} deleteWhat="handover" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="hint">Hand something to a shelter, community fridge or donation drive near you, then tap what you gave and add a photo. Nothing is added without a photo.</p>
      </div>
    </section>
  );
}

/** Every Secret Santa gift sent with a photo, from every exchange in the world. */
export function WorldGiftWall() {
  const [posts, setPosts] = useState<GiftPost[] | null>(null);
  const load = () => api.giftWall().then((r) => setPosts(r.posts)).catch(() => setPosts([]));
  useEffect(() => {
    load();
  }, []);
  if (!posts) return <div className="loader"><Parcel size={40} /></div>;
  if (!posts.length) return <p className="empty-note">No gifts posted yet. Send yours with a photo from the mailbox and it shows up here for everyone.</p>;
  return (
    <ul className="polaroids">
      {posts.map((p, i) => (
        <li key={p.id} className="polaroid" style={{ ['--tilt' as string]: `${((i % 3) - 1) * 2.5}deg` }}>
          {p.photoKey && <ProofPhoto path={p.photoKey} alt={`Gift for ${p.to}`} />}
          <p className="caption">{p.caption || `On its way to ${p.to}`}</p>
          <p className="route">
            {p.from}
            {p.fromCity ? `, ${p.fromCity}` : ''} to {p.to}
            {p.toCity ? `, ${p.toCity}` : ''}
          </p>
          <SocialBar
            item={p}
            mine={p.mine}
            act={async (a) => {
              await api.giftWallAct(p.id, a);
              load();
            }}
          />
        </li>
      ))}
    </ul>
  );
}
