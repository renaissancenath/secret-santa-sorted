import { useEffect, useState, type FormEvent } from 'react';
import { fetchUserAttributes } from 'aws-amplify/auth';
import { api, type GroupSummary } from './api';
import { go } from './App';
import { Envelope, Scissors, Stocking, Tree, Arrow } from './ui/Icons';

const nextChristmas = () => {
  const now = new Date();
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  return `${year}-12-25`;
};

export function daysUntil(date: string) {
  const ms = new Date(`${date}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime();
  return Math.round(ms / 86400000);
}

export function money(amount: number, currency: string) {
  if (amount === 0) return 'Handmade';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

const PRESETS = [0, 300, 500, 1000, 2000];

/** Inside the cabin an exchange opens in the laptop's window; elsewhere it gets its own page. */
export function openExchange(groupId: string, inLaptop: boolean) {
  if (inLaptop) window.dispatchEvent(new CustomEvent('open-exchange', { detail: groupId }));
  else go(`/g/${groupId}`);
}

export default function Home({ inviteCode, only, profile }: { inviteCode?: string; only?: 'create' | 'join'; profile?: { name: string; city: string } | null }) {
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [myName, setMyName] = useState(profile?.name ?? '');
  const [myCity, setMyCity] = useState(profile?.city ?? '');
  const [mode, setMode] = useState<'join' | 'create' | null>(only ?? (inviteCode ? 'join' : null));
  const [code, setCode] = useState(inviteCode ?? '');
  const [form, setForm] = useState({ name: '', budget: 500, currency: 'INR', exchangeDate: nextChristmas() });
  const [kind, setKind] = useState({ on: true, cause: 'Winter kits for a night shelter in our cities', goal: 25 });

  useEffect(() => {
    if (only) return;
    api.myGroups().then(setGroups).catch((e) => setError(e.message));
    fetchUserAttributes()
      .then((a) => setMyName((n) => n || a.preferred_username || ''))
      .catch(() => {});
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { groupId } = await api.createGroup({
        ...form,
        me: { name: myName, city: myCity },
        kindness: kind.on && kind.cause.trim() ? { cause: kind.cause, goal: kind.goal } : undefined,
      });
      openExchange(groupId, !!only);
    });
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { groupId } = await api.join({ code, name: myName, city: myCity });
      openExchange(groupId, !!only);
    });
  };

  const aboutMe = (
    <div className="row">
      <label>
        Your name
        <input required maxLength={60} value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="Riya" />
      </label>
      <label>
        Your city
        <input required maxLength={60} value={myCity} onChange={(e) => setMyCity(e.target.value)} placeholder="Pune" />
      </label>
    </div>
  );

  if (only) {
    return <div className="home only">{mode === 'create' ? createForm() : joinForm()}</div>;
  }

  return (
    <div className="home">
      <h1 className="page-title">
        {myName ? (
          <>
            Merry everything, <em>{myName}</em>
          </>
        ) : (
          'Your exchanges'
        )}
      </h1>

      {groups && groups.length > 0 && (
        <ul className="tags">
          {groups.map((g, i) => {
            const d = daysUntil(g.exchangeDate);
            return (
              <li key={g.id} style={{ ['--tilt' as string]: `${(i % 2 ? 1 : -1) * (1 + (i % 3))}deg` }}>
                <a href={`#/g/${g.id}`} className="tag">
                  <span className="tag-hole" />
                  <span className="tag-days">
                    <b>{Math.max(d, 0)}</b>
                    <small>{d === 1 ? 'day' : 'days'} to go</small>
                  </span>
                  <strong>{g.name}</strong>
                  <span className="tag-meta">
                    {money(g.budget, g.currency)}
                    {g.isOrganizer ? ' · you organise' : ''}
                  </span>
                  <span className={`stamp ${g.status}`}>{g.status === 'drawn' ? 'Drawn' : 'Open'}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {groups === null && !error && <div className="skeleton-tags" />}

      <div className="choices">
        <button className={`choice ${mode === 'create' ? 'on' : ''}`} onClick={() => setMode('create')}>
          <Tree size={44} />
          <strong>Start an exchange</strong>
          <span>You’ll get a code to share</span>
        </button>
        <button className={`choice ${mode === 'join' ? 'on' : ''}`} onClick={() => setMode('join')}>
          <Envelope size={44} />
          <strong>I have a code</strong>
          <span>Six letters from a friend</span>
        </button>
      </div>

      {mode === 'create' && createForm()}
      {mode === 'join' && joinForm()}
      {!mode && error && <p className="error on-dark">{error}</p>}
    </div>
  );

  function createForm() {
    return (
        <form onSubmit={create} className="paper form-card">
          {aboutMe}
          <label>
            Call it something
            <input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Hostel Wing B, five cities later" />
          </label>
          <div className="field">
            <span className="label">Budget per gift</span>
            <div className="presets">
              {PRESETS.map((p) => (
                <button type="button" key={p} className={form.budget === p ? 'on' : ''} onClick={() => setForm({ ...form, budget: p })}>
                  {p === 0 ? (
                    <>
                      <Scissors size={16} /> Handmade
                    </>
                  ) : (
                    money(p, form.currency)
                  )}
                </button>
              ))}
              <input
                type="number"
                min={0}
                aria-label="Custom budget"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: Math.max(0, Number(e.target.value)) })}
              />
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} aria-label="Currency">
                {['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            {form.budget === 0 && <p className="hint">Everyone makes something: a letter, a playlist, a sketch, a home-cooked treat.</p>}
          </div>
          <label>
            We open gifts on
            <input required type="date" value={form.exchangeDate} onChange={(e) => setForm({ ...form, exchangeDate: e.target.value })} />
          </label>

          <div className={`kind-toggle ${kind.on ? 'on' : ''}`}>
            <label className="check">
              <input type="checkbox" checked={kind.on} onChange={(e) => setKind({ ...kind, on: e.target.checked })} />
              <Stocking size={26} />
              <span>
                <strong>Fill a Kindness Stocking too</strong>
                <small>Friends pledge winter essentials for people who need them</small>
              </span>
            </label>
            {kind.on && (
              <div className="row">
                <label className="grow">
                  For
                  <input maxLength={120} value={kind.cause} onChange={(e) => setKind({ ...kind, cause: e.target.value })} />
                </label>
                <label className="narrow">
                  Goal (items)
                  <input type="number" min={1} max={10000} value={kind.goal} onChange={(e) => setKind({ ...kind, goal: Number(e.target.value) })} />
                </label>
              </div>
            )}
          </div>

          <button className="btn red big" disabled={busy}>
            {busy ? 'Wrapping it up…' : 'Create and get the code'} <Arrow size={18} />
          </button>
          {error && <p className="error">{error}</p>}
        </form>
    );
  }

  function joinForm() {
    return (
        <form onSubmit={join} className="paper form-card">
          <label>
            Invite code
            <input required className="code-input" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7QX2M" />
          </label>
          {aboutMe}
          <button className="btn red big" disabled={busy}>
            {busy ? 'Joining…' : 'Join the exchange'} <Arrow size={18} />
          </button>
          {error && <p className="error">{error}</p>}
        </form>
    );
  }
}
