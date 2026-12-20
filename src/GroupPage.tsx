import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadData } from 'aws-amplify/storage';
import { api, type GroupView, type PledgeItem, type SocialAction } from './api';
import SocialBar from './ui/Social';
import { daysUntil, money } from './Home';
import { playChime } from './audio/music';
import Confetti from './ui/Confetti';
import Postmark from './ui/Postmark';
import { ProofPhoto, SendGift, compress } from './home/Photos';
import { askJingleAbout, setJingleContext } from './chat/ChatWidget';
import {
  Back, Calendar, Check, Coin, Copy, Gift, Hat, Lock, Parcel, People, Pin, Plus, Close, Scroll, Envelope, Shuffle, Stocking, pledgeIcons,
} from './ui/Icons';

type Notice = { kind: 'ok' | 'warn' | 'error'; text: string; names?: string[] } | null;

export default function GroupPage({ groupId, onBack }: { groupId: string; onBack?: () => void }) {
  const [view, setView] = useState<GroupView | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api
        .group(groupId)
        .then(setView)
        .catch((e) => setNotice({ kind: 'error', text: e.message })),
    [groupId],
  );

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!view) return;
    setJingleContext({
      page: 'exchange',
      budget: view.group.budget,
      currency: view.group.currency,
      wishlist: view.myMatch?.wishlist,
      city: view.myMatch?.city,
    });
    return () => setJingleContext(undefined);
  }, [view]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setNotice({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!view) {
    return <div className="paper">{notice ? <p className="error">{notice.text}</p> : <div className="loader"><Gift size={40} /></div>}</div>;
  }

  const { group, isOrganizer, me, members, myMatch, mySanta } = view;
  const active = members.filter((m) => m.status === 'active');
  const days = daysUntil(group.exchangeDate);
  const inviteLink = `${window.location.origin}${window.location.pathname}#/join/${group.inviteCode}`;
  const cities = new Set(active.map((m) => m.city.trim().toLowerCase())).size;

  const stage = me.status !== 'active' ? -1 : group.status === 'open' ? (me.wishlist.length ? 2 : 1) : myMatch?.shippedAt ? 5 : 3;

  return (
    <div className="group">
      {onBack ? (
        <button type="button" className="back" onClick={onBack}>
          <Back size={18} /> All exchanges
        </button>
      ) : (
        <a href="#/" className="back">
          <Back size={18} /> All exchanges
        </a>
      )}

      <section className="postcard-hero">
        <div className="airmail" aria-hidden="true" />
        <div className="hero-body">
          <div>
            <h1 className="display small">{group.name}</h1>
            <ul className="facts">
              <li>
                <Coin size={20} /> {group.budget === 0 ? 'Handmade gifts' : `${money(group.budget, group.currency)} a gift`}
              </li>
              <li>
                <Calendar size={20} /> {new Date(`${group.exchangeDate}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
                {days >= 0 && <b className="count">{days} days</b>}
              </li>
              <li>
                <People size={20} /> {active.length} friends, {cities} {cities === 1 ? 'city' : 'cities'}
              </li>
            </ul>
          </div>
          {group.status === 'open' ? (
            <button
              className="stamp-code"
              onClick={() => navigator.clipboard?.writeText(inviteLink).then(() => setNotice({ kind: 'ok', text: 'Invite link copied. Paste it in your group chat.' }))}
              title="Copy invite link"
            >
              <small>Invite code</small>
              <b>{group.inviteCode}</b>
              <span>
                <Copy size={14} /> Copy link
              </span>
            </button>
          ) : (
            <div className="postmark-drawn" aria-label="Names drawn">
              <span>Names</span>
              <b>Drawn</b>
              <span>{group.drawnAt ? new Date(group.drawnAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}</span>
            </div>
          )}
        </div>
      </section>

      {stage >= 0 && <Track stage={stage} />}

      {notice && (
        <div className={`notice ${notice.kind}`} role="status">
          <span>
            {notice.text}
            {notice.names && notice.names.length > 0 && <strong> {notice.names.join(', ')}</strong>}
          </span>
          <button className="icon-btn" onClick={() => setNotice(null)} aria-label="Dismiss">
            <Close size={16} />
          </button>
        </div>
      )}

      {group.status === 'drawn' && me.status === 'active' && myMatch && (
        <RevealCard
          groupId={group.id}
          match={myMatch}
          budget={group.budget}
          currency={group.currency}
          busy={busy}
          onShipped={(s) => act(async () => { await api.shipped(group.id, { shipped: s }); })}
          onSent={(p) => { setNotice({ kind: 'ok', text: `Posted to the gift wall. +${p} points.` }); load(); }}
        />
      )}
      {group.status === 'drawn' && mySanta?.shippedAt && me.status === 'active' && (
        <div className="notice ok incoming">
          <Parcel size={22} /> <span>Your Secret Santa has sent your gift. No peeking.</span>
          {mySanta.proofKey && <ProofPhoto path={mySanta.proofKey} alt="Your incoming gift" />}
        </div>
      )}
      {view.revealDay && <RevealBoard view={view} />}
      {me.status === 'dropped' && <div className="notice warn">You’ve left this exchange. Your Santa was quietly given someone else.</div>}

      <div className="columns">
        {me.status === 'active' && (
          <MyWishlist
            key={me.wishlist.join('|') + me.deliveryNote + me.city}
            groupId={group.id}
            me={me}
            zeroBudget={group.budget === 0}
            onSaved={() => {
              setNotice({ kind: 'ok', text: 'Saved. Only your Secret Santa can read it.' });
              load();
            }}
          />
        )}

        <section className="paper">
          <h2 className="card-title">
            <People size={24} /> Who’s in
          </h2>
          <ul className="postmarks">
            {members.map((m, i) => (
              <MemberRow
                key={m.userId}
                member={m}
                tone={m.status === 'dropped' ? 'grey' : (['red', 'green', 'gold'] as const)[i % 3]}
                isMe={m.userId === me.userId}
                isOrganizerView={isOrganizer}
                busy={busy}
                onRemove={() =>
                  act(async () => {
                    const r = await api.dropout(group.id, m.userId === me.userId ? undefined : m.userId);
                    setNotice({ kind: 'ok', text: dropoutMessage(m.name, m.userId === me.userId, r.changed, r.strategy) });
                  })
                }
              />
            ))}
          </ul>
        </section>
      </div>

      {isOrganizer && group.status === 'open' && (
        <OrganiserPanel
          view={view}
          busy={busy}
          onAddExclusion={(giver, receiver, mutual) => act(async () => { await api.addExclusion(group.id, { giver, receiver, mutual }); })}
          onRemoveExclusion={(giver, receiver, mutual) => act(async () => { await api.removeExclusion(group.id, { giver, receiver, mutual }); })}
          onDraw={() =>
            act(async () => {
              const r = await api.draw(group.id);
              if (r.ok) setNotice({ kind: 'ok', text: `Done. ${r.matched} people each have someone to surprise, and not even you know who.` });
              else setNotice({ kind: 'warn', text: r.reason, names: r.blockedNames });
            })
          }
        />
      )}
      {!isOrganizer && group.status === 'open' && (
        <div className="notice waiting">
          <Hat size={22} /> <span>Waiting for the organiser to draw names. Perfect time to write your wishlist.</span>
        </div>
      )}

      <GiftWall view={view} onChanged={load} />

      <KindnessStocking
        view={view}
        busy={busy}
        onPledge={(item, qty, photoKey) =>
          act(async () => {
            const r = await api.pledge(group.id, { item, qty, photoKey });
            setNotice({ kind: 'ok', text: `Thank you. Your handover is in the stocking. +${r.points} points` });
          })
        }
        onSetup={(cause, goal) => act(async () => { await api.setKindness(group.id, { cause, goal }); })}
        onDelivered={(p) => { setNotice({ kind: 'ok', text: `Handover proved. +${p} points` }); load(); }}
        onChanged={load}
      />
    </div>
  );
}

const STAGES = ['Joined', 'Wishlist', 'Draw', 'Unwrap', 'Sent'];
function Track({ stage }: { stage: number }) {
  return (
    <ol className="track" aria-label="Your progress">
      {STAGES.map((s, i) => (
        <li key={s} className={i < stage ? 'done' : i === stage ? 'now' : ''}>
          <span className="bauble">{i < stage ? <Check size={16} /> : i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

function dropoutMessage(name: string, isMe: boolean, changed: number, strategy: string) {
  if (strategy === 'none') return isMe ? 'You’ve left the exchange.' : `${name} is out.`;
  const who = isMe ? 'You’ve left.' : `${name} has dropped out.`;
  if (strategy === 'redraw') return `${who} The pairs left no small fix, so names were redrawn and everyone has been told.`;
  return `${who} Fixed: ${changed} ${changed === 1 ? 'person has' : 'people have'} a new match, everyone else keeps theirs, and nobody saw the list.`;
}

export function RevealCard({
  groupId, match, budget, currency, onShipped, busy, onSent,
}: {
  groupId: string;
  match: NonNullable<GroupView['myMatch']>;
  budget: number;
  currency: string;
  onShipped: (shipped: boolean) => void;
  busy: boolean;
  onSent?: (points: number) => void;
}) {
  const [open, setOpen] = useState(() => !!match.openedAt);
  const [sending, setSending] = useState(false);
  const [opening, setOpening] = useState(false);
  const [burst, setBurst] = useState(0);

  const reveal = () => {
    setOpening(true);
    playChime();
    setTimeout(() => setBurst(Date.now()), 450);
    api.opened(groupId).catch(() => {});
    setTimeout(() => setOpen(true), 900);
  };

  return (
    <>
      <Confetti fire={burst} />
      {!open ? (
        <button className={`present ${opening ? 'opening' : ''}`} onClick={reveal} disabled={opening}>
          <span className="present-box" aria-hidden="true">
            <span className="body" />
            <span className="lid" />
            <span className="bow" />
          </span>
          <strong>{match.changedAt ? 'Plans changed. You have a new match.' : 'Your match is inside'}</strong>
          <span className="sub">Tap to unwrap. Check nobody’s looking over your shoulder.</span>
        </button>
      ) : (
        <section className="letter">
          {match.changedAt && <p className="changed">Someone dropped out, so you have a new person to surprise.</p>}
          <p className="eyebrow">You are Secret Santa for</p>
          <p className="dear">Dear Santa,</p>
          <p className="letter-line">
            I’m <span className="hand-name">{match.name}</span> and I live in <b>{match.city}</b>.
          </p>
          {match.wishlist.length ? (
            <>
              <p className="letter-line">This winter I’d love…</p>
              <ul className="wishes">
                {match.wishlist.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </>
          ) : match.letterHidden ? (
            <p className="letter-line muted">This letter is sealed right now. Try again in a minute.</p>
          ) : (
            <p className="letter-line muted">I haven’t written my wishlist yet. Check back soon.</p>
          )}
          <div className="letter-foot">
            <div className="address">
              <Pin size={20} />
              <span>{match.deliveryNote || 'No address yet.'}</span>
            </div>
            <div className="budget-pill">
              <Coin size={18} /> {budget === 0 ? 'Make it by hand' : `About ${money(budget, currency)}`}
            </div>
          </div>
          <div className="actions">
            <button
              className="btn ghost"
              onClick={() =>
                askJingleAbout(
                  `Gift ideas for ${match.name} in ${match.city}, budget ${budget === 0 ? 'zero (handmade)' : `${budget} ${currency}`}${match.wishlist.length ? `. Their wishlist: ${match.wishlist.join('; ')}` : ''}`,
                )
              }
            >
              <Hat size={18} /> Ask Jingle for ideas
            </button>
            {match.shippedAt ? (
              <>
                <span className="sent-stamp">
                  <Parcel size={18} /> Sent
                </span>
                <button className="btn ghost small" disabled={busy} onClick={() => onShipped(false)}>
                  Undo
                </button>
              </>
            ) : (
              !sending && (
                <button className="btn red" disabled={busy} onClick={() => setSending(true)}>
                  <Parcel size={18} /> I’ve sent it
                </button>
              )
            )}
          </div>
          {match.shippedAt && match.proofKey && <ProofPhoto path={match.proofKey} alt="Your gift" />}
          {sending && !match.shippedAt && (
            <SendGift
              groupId={groupId}
              toName={match.name}
              onSent={(p) => {
                setSending(false);
                onSent?.(p);
              }}
            />
          )}
        </section>
      )}
    </>
  );
}

export function MyWishlist({ groupId, me, zeroBudget, onSaved }: { groupId: string; me: GroupView['me']; zeroBudget: boolean; onSaved: () => void }) {
  const [wishes, setWishes] = useState<string[]>(me.wishlist.length ? me.wishlist : ['']);
  const [note, setNote] = useState(me.deliveryNote);
  const [city, setCity] = useState(me.city);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.updateMe(groupId, { wishlist: wishes.map((w) => w.trim()).filter(Boolean), deliveryNote: note, city });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const ideas = zeroBudget
    ? ['A letter about our best memory', 'A playlist for long train rides', 'Something you baked']
    : ['Woolly socks, size M', 'A book you loved this year', 'Dark chocolate, the bitter kind'];

  return (
    <section className="paper lined">
      <h2 className="card-title">
        <Scroll size={24} /> My letter to Santa
      </h2>
      <p className="private">
        <Lock size={16} /> Only the person who draws you can read this
      </p>
      <ol className="wish-edit">
        {wishes.map((w, i) => (
          <li key={i}>
            <input value={w} maxLength={200} placeholder={ideas[i % 3]} onChange={(e) => setWishes(wishes.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Wish ${i + 1}`} />
            {wishes.length > 1 && (
              <button className="icon-btn" aria-label="Remove wish" onClick={() => setWishes(wishes.filter((_, j) => j !== i))}>
                <Close size={16} />
              </button>
            )}
          </li>
        ))}
      </ol>
      {wishes.length < 15 && (
        <button className="btn ghost small" onClick={() => setWishes([...wishes, ''])}>
          <Plus size={16} /> Another wish
        </button>
      )}
      <label>
        <span className="label-icon">
          <Pin size={16} /> City
        </span>
        <input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} />
      </label>
      <label>
        <span className="label-icon">
          <Envelope size={16} /> Send my gift to
        </span>
        <textarea rows={2} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Address, or 'hand it over at the New Year party'" />
      </label>
      <button className="btn red" disabled={busy} onClick={save}>
        {busy ? 'Sealing…' : 'Seal the letter'}
      </button>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

export function MemberRow({
  member, tone, isMe, isOrganizerView, busy, onRemove,
}: {
  member: GroupView['members'][number];
  tone: 'red' | 'green' | 'gold' | 'grey';
  isMe: boolean;
  isOrganizerView: boolean;
  busy: boolean;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const dropped = member.status === 'dropped';
  const canAct = !dropped && !member.isOrganizer && (isOrganizerView || isMe);

  return (
    <li className={dropped ? 'dropped' : ''}>
      <Postmark name={member.name} city={member.city} tone={tone} size={58} />
      <span className="who">
        <strong>
          {member.name}
          {isMe && <small> (you)</small>}
        </strong>
        <span className="meta">
          {member.isOrganizer && <span className="badge">organiser</span>}
          {dropped ? (
            <span className="badge grey">dropped out</span>
          ) : member.hasWishlist ? (
            <span className="badge green">
              <Check size={12} /> letter sent
            </span>
          ) : (
            <span className="badge faint">still writing</span>
          )}
        </span>
      </span>
      {canAct &&
        (confirming ? (
          <span className="confirm">
            <button className="btn red small" disabled={busy} onClick={() => { setConfirming(false); onRemove(); }}>
              {isMe ? 'Yes, leave' : 'Yes, they’re out'}
            </button>
            <button className="btn ghost small" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button className="btn ghost small" onClick={() => setConfirming(true)}>
            {isMe ? 'Leave' : 'Can’t make it'}
          </button>
        ))}
    </li>
  );
}

export function OrganiserPanel({
  view, busy, onAddExclusion, onRemoveExclusion, onDraw,
}: {
  view: GroupView;
  busy: boolean;
  onAddExclusion: (giver: string, receiver: string, mutual: boolean) => void;
  onRemoveExclusion: (giver: string, receiver: string, mutual: boolean) => void;
  onDraw: () => void;
}) {
  const active = view.members.filter((m) => m.status === 'active');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [mutual, setMutual] = useState(true);

  const shown = view.exclusions.filter(
    (e) => !(e.giver > e.receiver && view.exclusions.some((x) => x.giver === e.receiver && x.receiver === e.giver)),
  );
  const isMutual = (e: { giver: string; receiver: string }) => view.exclusions.some((x) => x.giver === e.receiver && x.receiver === e.giver);

  return (
    <section className="paper organiser">
      <h2 className="card-title">
        <Hat size={24} /> Organiser’s desk
      </h2>
      <div className="columns">
        <div>
          <h3>Keep apart</h3>
          <p className="hint">Couples, flatmates, last year’s pair.</p>
          <div className="pair-picker">
            <select value={a} onChange={(e) => setA(e.target.value)} aria-label="First person">
              <option value="">Someone</option>
              {active.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
            <button type="button" className="dir" onClick={() => setMutual(!mutual)} title="Change direction" aria-label={mutual ? 'Both ways' : 'One way'}>
              {mutual ? '⇄' : '→'}
            </button>
            <select value={b} onChange={(e) => setB(e.target.value)} aria-label="Second person">
              <option value="">someone else</option>
              {active.filter((m) => m.userId !== a).map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              className="btn ghost small"
              disabled={busy || !a || !b || a === b}
              onClick={() => {
                onAddExclusion(a, b, mutual);
                setA('');
                setB('');
              }}
            >
              <Plus size={16} /> Add
            </button>
          </div>
          <p className="hint">{mutual ? 'Neither draws the other.' : 'Only the first can’t draw the second.'} Tap the arrow to switch.</p>
          <ul className="pairs">
            {shown.map((e) => (
              <li key={`${e.giver}-${e.receiver}`}>
                <span>{e.giverName}</span>
                <span className="dir-label">{isMutual(e) ? '⇄' : '→'}</span>
                <span>{e.receiverName}</span>
                <button className="icon-btn" aria-label="Remove pair" disabled={busy} onClick={() => onRemoveExclusion(e.giver, e.receiver, isMutual(e))}>
                  <Close size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="draw-box">
          <div className="hat-art" aria-hidden="true">
            <Hat size={64} />
          </div>
          <button className="btn red big" disabled={busy || active.length < 3} onClick={onDraw}>
            <Shuffle size={20} /> Draw names for {active.length}
          </button>
          <p className="hint">{active.length < 3 ? 'You need at least three people.' : 'You won’t see the result either. Joining closes after the draw.'}</p>
        </div>
      </div>
    </section>
  );
}

const ITEMS: { id: PledgeItem; label: string }[] = [
  { id: 'blanket', label: 'Blanket' },
  { id: 'sweater', label: 'Sweater' },
  { id: 'socks', label: 'Warm socks' },
  { id: 'meal', label: 'Hot meal' },
  { id: 'books', label: 'Books' },
  { id: 'toy', label: 'Toy' },
];

export function KindnessStocking({
  view, busy, onPledge, onSetup, onDelivered, onChanged,
}: {
  view: GroupView;
  busy: boolean;
  onPledge: (item: PledgeItem, qty: number, photoKey: string) => void | Promise<void>;
  onSetup: (cause: string, goal: number) => void;
  onDelivered?: (points: number) => void;
  /** Called after a like, comment, report, delete or thank-you note, so the view reloads. */
  onChanged?: () => void;
}) {
  const k = view.kindness;
  const [cause, setCause] = useState('Winter kits for a night shelter in our cities');
  const [goal, setGoal] = useState(25);
  const [qty, setQty] = useState(1);
  // A handover only goes in with its photo: pick the item, then the photo, and it is added.
  const [pending, setPending] = useState<PledgeItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);

  if (!k.cause) {
    if (!view.isOrganizer) return null;
    return (
      <section className="paper kindness setup">
        <Stocking size={44} />
        <div className="kindness-body">
          <h2 className="card-title">Hang a Kindness Stocking</h2>
          <p className="hint">Friends pledge winter essentials for people in their own city who need them.</p>
          <div className="row">
            <input value={cause} maxLength={120} onChange={(e) => setCause(e.target.value)} aria-label="Who it's for" />
            <input type="number" min={1} value={goal} onChange={(e) => setGoal(Number(e.target.value))} aria-label="Goal" className="narrow" />
            <button className="btn red" disabled={busy || !cause.trim()} onClick={() => onSetup(cause, goal)}>
              Hang it up
            </button>
          </div>
        </div>
      </section>
    );
  }

  const pct = Math.min(100, Math.round((k.total / (k.goal || 1)) * 100));
  const level = 150 - (pct / 100) * 122;
  return (
    <section className="paper kindness">
      <div className="stocking-art" aria-label={`${k.total} of ${k.goal} things pledged`}>
        <svg viewBox="0 0 120 170">
          <defs>
            <clipPath id="sock">
              <path d="M30 28h52v70l-38 34a20 20 0 0 1-28-28l14-12z" />
            </clipPath>
          </defs>
          <path d="M30 28h52v70l-38 34a20 20 0 0 1-28-28l14-12z" fill="#f7f1e3" stroke="#b3122e" strokeWidth="3" />
          <g clipPath="url(#sock)">
            <rect x="0" y={level} width="120" height="160" fill="#b3122e" className="fill" />
            <path d={`M-30 ${level} q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 v6 h-150z`} fill="#d62f4b" className="wave" />
          </g>
          <rect x="24" y="10" width="64" height="22" rx="6" fill="#fff" stroke="#b3122e" strokeWidth="3" />
        </svg>
        <b>{pct}%</b>
      </div>
      <div className="kindness-body">
        <h2 className="card-title">
          <Stocking size={24} /> Kindness Stocking
        </h2>
        <p className="cause">{k.cause}</p>
        <p className="tally">
          <b>{k.total}</b> of {k.goal} things handed over, with photo proof{k.cities.length ? `, in ${k.cities.join(', ')}` : ''}
          {k.promised > 0 && <span className="promised"> · {k.promised} older promises still need a photo</span>}
        </p>
        {view.me.status === 'active' && (
          <>
            <div className="pledge-grid">
              {ITEMS.map((it) => {
                const I = pledgeIcons[it.id];
                return (
                  <button key={it.id} className="pledge" disabled={busy || uploading} onClick={() => { setPending(it.id); photoInput.current?.click(); }}>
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
                setPhotoError('');
                try {
                  const blob = await compress(f);
                  const key = `deeds/${crypto.randomUUID()}.jpg`;
                  await uploadData({ path: key, data: blob, options: { contentType: 'image/jpeg' } }).result;
                  await onPledge(pending, qty, key);
                } catch (err) {
                  setPhotoError((err as Error).message);
                } finally {
                  setUploading(false);
                  setPending(null);
                }
              }}
            />
            {uploading && <p className="hint">Uploading your photo…</p>}
            {photoError && <p className="error">{photoError}</p>}
            <label className="qty">
              How many?
              <input type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(50, Number(e.target.value))))} />
            </label>
          </>
        )}
        <KindnessFeed view={view} onDelivered={onDelivered} onChanged={onChanged ?? (() => {})} />
        <p className="hint">Hand something to a shelter, community fridge or donation drive near you, then tap what you gave and add a photo of the handover. Nothing is added without a photo.</p>
      </div>
    </section>
  );
}

type FeedItem =
  | { kind: 'pledge'; at: string; p: GroupView['kindness']['recent'][number] }
  | { kind: 'thanks'; at: string; t: GroupView['kindness']['thanks'][number] }
  | { kind: 'gift'; at: string; text: string };

/**
 * The stocking's story, both ways round: everything everyone did, what you did, and what
 * others did for you (thank-you notes, the gift from your Secret Santa, likes and comments
 * on your handovers).
 */
function KindnessFeed({ view, onDelivered, onChanged }: { view: GroupView; onDelivered?: (points: number) => void; onChanged: () => void }) {
  const k = view.kindness;
  const [tab, setTab] = useState<'all' | 'forMe'>('all');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const others = view.members.filter((m) => m.status === 'active' && m.userId !== view.me.userId);
  const thanks = k.thanks ?? [];

  const items: FeedItem[] = [
    ...k.recent.map((p) => ({ kind: 'pledge' as const, at: p.createdAt, p })),
    ...thanks.map((t) => ({ kind: 'thanks' as const, at: t.createdAt, t })),
  ];
  if (view.myMatch?.shippedAt) items.push({ kind: 'gift', at: view.myMatch.shippedAt, text: `You sent your Secret Santa gift to ${view.myMatch.name}.` });
  if (view.mySanta?.shippedAt)
    items.push({ kind: 'gift', at: view.mySanta.shippedAt, text: view.mySanta.name ? `${view.mySanta.name} was your Secret Santa and sent you a gift.` : 'Your Secret Santa sent you a gift. It is on its way.' });
  const mineGift = (it: FeedItem) => it.kind === 'gift' && it.text.startsWith('You sent');
  const shown = items
    .filter((it) =>
      tab === 'all'
        ? it.kind !== 'gift'
        : (it.kind === 'thanks' && it.t.toMe) ||
          (it.kind === 'gift' && !mineGift(it)) ||
          // your handovers that other people liked or commented on
          (it.kind === 'pledge' && it.p.mine && (it.p.cheers - (it.p.cheered ? 1 : 0) > 0 || it.p.comments.some((c) => !c.mine))),
    )
    .sort((a, b) => b.at.localeCompare(a.at));

  const pledgeAct = (id: string) => async (a: SocialAction) => {
    await api.kindnessAct(view.group.id, 'pledge', id, a);
    onChanged();
  };
  const thanksAct = (id: string) => async (a: SocialAction) => {
    await api.kindnessAct(view.group.id, 'thanks', id, a);
    onChanged();
  };
  const empty = { all: 'Nothing here yet. Add a handover with a photo above to start.', forMe: 'Nothing for you yet. When a friend thanks you, your Santa ships your gift, or people like or comment on your handovers, it shows up here.' }[tab];

  return (
    <div className="kind-feed">
      <div className="tabs-row">
        <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Everyone</button>
        <button className={tab === 'forMe' ? 'on' : ''} onClick={() => setTab('forMe')}>Done for me</button>
      </div>
      {shown.length === 0 ? (
        <p className="empty-note">{empty}</p>
      ) : (
        <ul className="recent proofs">
          {shown.map((it) =>
            it.kind === 'pledge' ? (
              <li key={`p${it.p.id}`} className={it.p.proofKey ? 'done' : 'open'}>
                {it.p.proofKey && <ProofPhoto path={it.p.proofKey} alt={`${it.p.name} handing over ${it.p.item}`} />}
                <div className="feed-body">
                  <span>
                    <b>{it.p.mine ? 'You' : it.p.name}</b> gave {it.p.qty} × {ITEMS.find((x) => x.id === it.p.item)?.label.toLowerCase()}{' '}
                    {it.p.proofKey ? <em className="ok">handed over</em> : <em>promised</em>}
                  </span>
                  {it.p.mine && !it.p.proofKey && onDelivered && <DeliverButton groupId={view.group.id} pledgeId={it.p.id} onDone={onDelivered} />}
                  <SocialBar item={it.p} mine={it.p.mine} act={pledgeAct(it.p.id)} deleteWhat="pledge" />
                </div>
              </li>
            ) : it.kind === 'thanks' ? (
              <li key={`t${it.t.id}`} className="thanks">
                <div className="feed-body">
                  <span>
                    <b>{it.t.fromMe ? 'You' : it.t.from}</b> thanked <b>{it.t.toMe ? 'you' : it.t.to}</b>
                  </span>
                  <p className="thanks-text">{it.t.text}</p>
                  <SocialBar item={it.t} mine={it.t.fromMe} canDelete={it.t.fromMe || it.t.toMe} act={thanksAct(it.t.id)} deleteWhat="note" />
                </div>
              </li>
            ) : (
              <li key={`g${it.at}`} className="gift-line">
                <div className="feed-body"><span>{it.text}</span></div>
              </li>
            ),
          )}
        </ul>
      )}
      {view.me.status === 'active' && others.length > 0 && (
        <form
          className="thank-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await api.thank(view.group.id, to, note);
              setNote('');
              setTab('all');
              onChanged();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <b>Thank someone</b>
          <select value={to} onChange={(e) => setTo(e.target.value)} required aria-label="Who to thank">
            <option value="">Who?</option>
            {others.map((m) => (
              <option key={m.userId} value={m.userId}>{m.name}</option>
            ))}
          </select>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="For driving the blankets to the shelter with me" required />
          <button className="btn small" disabled={busy || !to || !note.trim()}>Send thanks</button>
          {error && <p className="error">{error}</p>}
        </form>
      )}
    </div>
  );
}

function DeliverButton({ groupId, pledgeId, onDone }: { groupId: string; pledgeId: string; onDone: (points: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <button className="btn small" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Uploading…' : 'Add handover photo'}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f || !f.type.startsWith('image/')) return;
          setBusy(true);
          setError('');
          try {
            const blob = await compress(f);
            const key = `deeds/${crypto.randomUUID()}.jpg`;
            await uploadData({ path: key, data: blob, options: { contentType: 'image/jpeg' } }).result;
            const r = await api.deliverPledge(groupId, pledgeId, key);
            onDone(r.points);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && <small className="error">{error}</small>}
    </>
  );
}

export function RevealBoard({ view }: { view: GroupView }) {
  return (
    <section className="paper reveal-board">
      <h2 className="card-title">
        <Gift size={24} /> Reveal day
      </h2>
      {view.mySanta?.name && (
        <p className="big-reveal">
          Your Secret Santa was <span className="hand-name">{view.mySanta.name}</span>
        </p>
      )}
      <ul className="reveal-list">
        {view.reveal.map((r, i) => (
          <li key={i}>
            <b>{r.giver}</b> <span className="dir-label">→</span> <b>{r.receiver}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GiftWall({ view, onChanged }: { view: GroupView; onChanged?: () => void }) {
  if (!view.posts.length) {
    return view.group.status === 'drawn' ? (
      <section className="paper gift-wall empty">
        <h2 className="card-title">
          <Parcel size={24} /> Gift wall
        </h2>
        <p className="hint">When someone sends their gift, it shows up here with a photo.</p>
      </section>
    ) : null;
  }
  return (
    <section className="paper gift-wall">
      <h2 className="card-title">
        <Parcel size={24} /> Gift wall
      </h2>
      <ul className="polaroids">
        {view.posts.map((p, i) => (
          <li key={p.id} className="polaroid" style={{ ['--tilt' as string]: `${((i % 3) - 1) * 2.5}deg` }}>
            {p.photoKey ? <ProofPhoto path={p.photoKey} alt={`Gift for ${p.to}`} /> : <div className="proof no-photo"><Parcel size={40} /></div>}
            <p className="caption">{p.caption || `On its way to ${p.to}`}</p>
            <p className="route">
              {p.from} to {p.to}
            </p>
            <SocialBar
              item={p}
              mine={p.mine}
              act={async (a) => {
                await api.postAct(view.group.id, p.id, a);
                onChanged?.();
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
