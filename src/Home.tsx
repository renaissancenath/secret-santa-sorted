import { useEffect, useState, type FormEvent } from 'react';
import { fetchUserAttributes } from 'aws-amplify/auth';
import { api, type GroupSummary } from './api';
import { go } from './App';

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
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export default function Home({ inviteCode }: { inviteCode?: string }) {
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [myName, setMyName] = useState('');
  const [myCity, setMyCity] = useState('');
  const [mode, setMode] = useState<'join' | 'create'>(inviteCode ? 'join' : 'create');
  const [code, setCode] = useState(inviteCode ?? '');
  const [form, setForm] = useState({ name: '', budget: '1000', currency: 'INR', exchangeDate: nextChristmas() });

  useEffect(() => {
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
        name: form.name,
        budget: Number(form.budget),
        currency: form.currency,
        exchangeDate: form.exchangeDate,
        me: { name: myName, city: myCity },
      });
      go(`/g/${groupId}`);
    });
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { groupId } = await api.join({ code, name: myName, city: myCity });
      go(`/g/${groupId}`);
    });
  };

  return (
    <div className="home">
      <section className="card">
        <h2>Your gift exchanges</h2>
        {groups === null && !error && <p className="muted">Loading…</p>}
        {groups?.length === 0 && <p className="muted">None yet. Start one below, or join with a code from a friend.</p>}
        <ul className="group-list">
          {groups?.map((g) => (
            <li key={g.id}>
              <a href={`#/g/${g.id}`}>
                <strong>{g.name}</strong>
                <span className="muted">
                  {money(g.budget, g.currency)} · {daysUntil(g.exchangeDate) >= 0 ? `${daysUntil(g.exchangeDate)} days to go` : 'done'}
                </span>
                <span className={`chip ${g.status}`}>{g.status === 'drawn' ? 'Names drawn' : 'Gathering people'}</span>
                {g.isOrganizer && <span className="chip org">Organiser</span>}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'create'} className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>
            Start an exchange
          </button>
          <button role="tab" aria-selected={mode === 'join'} className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>
            Join with a code
          </button>
        </div>

        <form onSubmit={mode === 'create' ? create : join} className="stack">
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

          {mode === 'create' ? (
            <>
              <label>
                Exchange name
                <input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Hostel Wing B, Class of '24" />
              </label>
              <div className="row">
                <label>
                  Budget per gift
                  <input required type="number" min={1} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
                </label>
                <label>
                  Currency
                  <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                    {['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Gifts open on
                  <input required type="date" value={form.exchangeDate} onChange={(e) => setForm({ ...form, exchangeDate: e.target.value })} />
                </label>
              </div>
              <button className="primary" disabled={busy}>
                {busy ? 'Creating…' : 'Create and get an invite code'}
              </button>
            </>
          ) : (
            <>
              <label>
                Invite code
                <input required className="code-input" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7QX2M" />
              </label>
              <button className="primary" disabled={busy}>
                {busy ? 'Joining…' : 'Join the exchange'}
              </button>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </form>
      </section>
    </div>
  );
}
