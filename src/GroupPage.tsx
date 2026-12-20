import { useCallback, useEffect, useState } from 'react';
import { api, type GroupView } from './api';
import { daysUntil, money } from './Home';

type Notice = { kind: 'ok' | 'warn' | 'error'; text: string; names?: string[] } | null;

export default function GroupPage({ groupId }: { groupId: string }) {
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
    return <div className="card">{notice ? <p className="error">{notice.text}</p> : <p className="muted">Loading…</p>}</div>;
  }

  const { group, isOrganizer, me, members, myMatch, mySanta } = view;
  const active = members.filter((m) => m.status === 'active');
  const days = daysUntil(group.exchangeDate);
  const inviteLink = `${window.location.origin}${window.location.pathname}#/join/${group.inviteCode}`;

  return (
    <div className="group">
      <a href="#/" className="back">
        ← All exchanges
      </a>
      <section className="card hero">
        <div>
          <h2>{group.name}</h2>
          <p className="facts">
            <span>💰 {money(group.budget, group.currency)} per gift</span>
            <span>📅 {new Date(`${group.exchangeDate}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}{days >= 0 ? ` · ${days} days to go` : ''}</span>
            <span>👥 {active.length} people in {new Set(active.map((m) => m.city.toLowerCase())).size} cities</span>
          </p>
        </div>
        {group.status === 'open' ? (
          <div className="invite">
            <span className="muted">Invite code</span>
            <strong className="code">{group.inviteCode}</strong>
            <button className="ghost" onClick={() => navigator.clipboard?.writeText(inviteLink).then(() => setNotice({ kind: 'ok', text: 'Invite link copied. Send it to your friends.' }))}>
              Copy invite link
            </button>
          </div>
        ) : (
          <span className="chip drawn big">🎲 Names drawn</span>
        )}
      </section>

      {notice && (
        <div className={`notice ${notice.kind}`} role="status">
          {notice.text}
          {notice.names && notice.names.length > 0 && <strong> ({notice.names.join(', ')})</strong>}
        </div>
      )}

      {group.status === 'drawn' && me.status === 'active' && myMatch && (
        <RevealCard groupId={group.id} match={myMatch} budget={money(group.budget, group.currency)} onShipped={(s) => act(async () => { await api.shipped(group.id, s); })} busy={busy} />
      )}
      {group.status === 'drawn' && mySanta?.shippedAt && me.status === 'active' && (
        <div className="notice ok">📦 Your Secret Santa has sent your gift. No peeking!</div>
      )}
      {me.status === 'dropped' && <div className="notice warn">You have left this exchange. Your Santa has been quietly given someone else.</div>}

      <div className="columns">
        {me.status === 'active' && <MyWishlist key={me.wishlist.join('|') + me.deliveryNote + me.city} groupId={group.id} me={me} onSaved={() => { setNotice({ kind: 'ok', text: 'Saved. Only your Secret Santa can see this.' }); load(); }} />}

        <section className="card">
          <h3>Who's in</h3>
          <ul className="members">
            {members.map((m) => (
              <MemberRow
                key={m.userId}
                member={m}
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
              if (r.ok) setNotice({ kind: 'ok', text: `Done! ${r.matched} people each have a match. Not even you can see who has whom.` });
              else setNotice({ kind: 'warn', text: r.reason, names: r.blockedNames });
            })
          }
        />
      )}
      {!isOrganizer && group.status === 'open' && (
        <div className="notice">⏳ Waiting for the organiser to draw names. Fill in your wishlist meanwhile.</div>
      )}
    </div>
  );
}

function dropoutMessage(name: string, isMe: boolean, changed: number, strategy: string) {
  if (strategy === 'none') return isMe ? 'You have left the exchange.' : `${name} has been removed.`;
  const who = isMe ? 'You have left.' : `${name} has dropped out.`;
  if (strategy === 'redraw') return `${who} The exclusions left no small fix, so names were redrawn for everyone and they've all been told.`;
  return `${who} Fixed it: ${changed} ${changed === 1 ? 'person has' : 'people have'} a new match and everyone else keeps theirs. Nobody's match was revealed.`;
}

function RevealCard({
  groupId,
  match,
  budget,
  onShipped,
  busy,
}: {
  groupId: string;
  match: NonNullable<GroupView['myMatch']>;
  budget: string;
  onShipped: (shipped: boolean) => void;
  busy: boolean;
}) {
  const key = `revealed:${groupId}:${match.name}`;
  const [open, setOpen] = useState(() => localStorage.getItem(key) === '1');
  const reveal = () => {
    localStorage.setItem(key, '1');
    setOpen(true);
  };

  if (!open) {
    return (
      <button className="card present" onClick={reveal}>
        <span className="bow">🎁</span>
        <strong>{match.changedAt ? 'You have a new match!' : 'Your match is ready'}</strong>
        <span className="muted">Tap to unwrap. Make sure nobody is looking over your shoulder.</span>
      </button>
    );
  }

  return (
    <section className="card reveal">
      {match.changedAt && (
        <div className="notice warn">
          Someone dropped out, so your match changed on {new Date(match.changedAt).toLocaleDateString()}. Here is who you're buying for now.
        </div>
      )}
      <p className="eyebrow">You are Secret Santa for</p>
      <h2 className="match-name">{match.name}</h2>
      <p className="facts">
        <span>📍 {match.city}</span>
        <span>💰 Keep it around {budget}</span>
      </p>
      <div className="columns">
        <div>
          <h4>Their wishlist</h4>
          {match.wishlist.length ? (
            <ul className="wishes">
              {match.wishlist.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">No wishes yet. Check back later, they'll show up here.</p>
          )}
        </div>
        <div>
          <h4>Where to send it</h4>
          <p className="note">{match.deliveryNote || <span className="muted">They haven't added delivery details yet.</span>}</p>
        </div>
      </div>
      <div className="actions">
        {match.shippedAt ? (
          <>
            <span className="chip drawn">📦 Marked as sent</span>
            <button className="ghost" disabled={busy} onClick={() => onShipped(false)}>
              Undo
            </button>
          </>
        ) : (
          <button className="primary" disabled={busy} onClick={() => onShipped(true)}>
            I've sent the gift
          </button>
        )}
      </div>
    </section>
  );
}

function MyWishlist({ groupId, me, onSaved }: { groupId: string; me: GroupView['me']; onSaved: () => void }) {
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

  return (
    <section className="card">
      <h3>My wishlist</h3>
      <p className="muted small">🔒 Private. Only the person who draws you will see this.</p>
      <ol className="wish-edit">
        {wishes.map((w, i) => (
          <li key={i}>
            <input
              value={w}
              maxLength={200}
              placeholder={['Woolly socks, size M', 'A book you loved this year', 'Anything with dark chocolate'][i % 3]}
              onChange={(e) => setWishes(wishes.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {wishes.length > 1 && (
              <button className="icon" aria-label="Remove wish" onClick={() => setWishes(wishes.filter((_, j) => j !== i))}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ol>
      {wishes.length < 15 && (
        <button className="ghost" onClick={() => setWishes([...wishes, ''])}>
          + Add a wish
        </button>
      )}
      <label>
        My city
        <input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} />
      </label>
      <label>
        Where should my gift go?
        <textarea rows={3} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Address, or 'hand it over at the New Year party'" />
      </label>
      <button className="primary" disabled={busy} onClick={save}>
        {busy ? 'Saving…' : 'Save my wishlist'}
      </button>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function MemberRow({
  member,
  isMe,
  isOrganizerView,
  busy,
  onRemove,
}: {
  member: GroupView['members'][number];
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
      <span className="avatar">{member.name.slice(0, 1).toUpperCase()}</span>
      <span className="who">
        <strong>
          {member.name}
          {isMe && ' (you)'}
        </strong>
        <span className="muted small">
          {member.city}
          {member.isOrganizer && ' · organiser'}
          {dropped ? ' · dropped out' : member.hasWishlist ? ' · wishlist ready ✓' : ' · no wishlist yet'}
        </span>
      </span>
      {canAct &&
        (confirming ? (
          <span className="confirm">
            <button className="danger" disabled={busy} onClick={() => { setConfirming(false); onRemove(); }}>
              {isMe ? 'Yes, leave' : 'Yes, remove'}
            </button>
            <button className="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button className="ghost small" onClick={() => setConfirming(true)}>
            {isMe ? 'Leave' : 'Mark as dropped out'}
          </button>
        ))}
    </li>
  );
}

function OrganiserPanel({
  view,
  busy,
  onAddExclusion,
  onRemoveExclusion,
  onDraw,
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

  // Show a two-way exclusion once.
  const shown = view.exclusions.filter(
    (e) => !(e.giver > e.receiver && view.exclusions.some((x) => x.giver === e.receiver && x.receiver === e.giver)),
  );
  const isMutual = (e: { giver: string; receiver: string }) =>
    view.exclusions.some((x) => x.giver === e.receiver && x.receiver === e.giver);

  return (
    <section className="card organiser">
      <h3>Organiser tools</h3>
      <div className="columns">
        <div>
          <h4>Off-limits pairs</h4>
          <p className="muted small">Couples, flatmates, or whoever drew each other last year.</p>
          <div className="row">
            <select value={a} onChange={(e) => setA(e.target.value)} aria-label="First person">
              <option value="">Someone…</option>
              {active.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
            <span className="between">{mutual ? '⇄' : '→'}</span>
            <select value={b} onChange={(e) => setB(e.target.value)} aria-label="Second person">
              <option value="">…and someone</option>
              {active.filter((m) => m.userId !== a).map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <label className="check">
            <input type="checkbox" checked={mutual} onChange={(e) => setMutual(e.target.checked)} /> Both ways
          </label>
          <button
            className="ghost"
            disabled={busy || !a || !b || a === b}
            onClick={() => {
              onAddExclusion(a, b, mutual);
              setA('');
              setB('');
            }}
          >
            Add pair
          </button>
          <ul className="exclusions">
            {shown.map((e) => (
              <li key={`${e.giver}-${e.receiver}`}>
                {e.giverName} {isMutual(e) ? '⇄' : '→'} {e.receiverName}
                <button
                  className="icon"
                  aria-label="Remove pair"
                  disabled={busy}
                  onClick={() => onRemoveExclusion(e.giver, e.receiver, isMutual(e))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="draw-box">
          <h4>Draw names</h4>
          <p className="muted small">
            Everyone gets one person to buy for, never themselves and never an off-limits pair. You won't see the result
            either. After the draw nobody new can join.
          </p>
          <button className="primary big" disabled={busy || active.length < 3} onClick={onDraw}>
            🎲 Draw names for {active.length} people
          </button>
          {active.length < 3 && <p className="muted small">You need at least 3 people.</p>}
        </div>
      </div>
    </section>
  );
}
