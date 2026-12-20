import { useState } from 'react';
import { api, type Profile } from '../api';
import Avatar from './Avatar';
import { AVATAR_OPTIONS, DEFAULT_AVATAR, type AvatarKey, type AvatarLook } from '../../amplify/functions/santa-api/avatar';

const ROWS: { key: AvatarKey; label: string; kind: 'color' | 'word' }[] = [
  { key: 'hat', label: 'Hat', kind: 'word' },
  { key: 'top', label: 'Jumper', kind: 'word' },
  { key: 'topColor', label: 'Jumper colour', kind: 'color' },
  { key: 'scarf', label: 'Scarf', kind: 'color' },
  { key: 'hair', label: 'Hair', kind: 'word' },
  { key: 'hairColor', label: 'Hair colour', kind: 'color' },
  { key: 'skin', label: 'Skin', kind: 'color' },
];

const WORDS: Record<string, string> = {
  none: 'None', beanie: 'Beanie', santa: 'Santa hat', earmuffs: 'Earmuffs', antlers: 'Antlers',
  sweater: 'Fair isle', reindeer: 'Reindeer', stripes: 'Stripes', hoodie: 'Hoodie',
  short: 'Short', bob: 'Bob', long: 'Long', curly: 'Curly', bun: 'Bun', bald: 'None',
};

/** The wardrobe: name, city and a few winter clothes. Saved to your account. */
export default function Wardrobe({ profile, onSaved }: { profile: Profile | null; onSaved: (first: boolean) => void }) {
  const [look, setLook] = useState<AvatarLook>({ ...DEFAULT_AVATAR, ...(profile?.avatar ?? {}) });
  const [name, setName] = useState(profile?.name ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.saveMe({ name, city, avatar: look });
      onSaved(!profile);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wardrobe">
      <div className="mirror">
        <div className="mirror-glass">
          <Avatar look={look} size={150} />
        </div>
        <button
          type="button"
          className="btn ghost small"
          onClick={() => {
            const pick = <K extends AvatarKey>(k: K) => AVATAR_OPTIONS[k][Math.floor(Math.random() * AVATAR_OPTIONS[k].length)];
            setLook({ skin: look.skin, hair: pick('hair'), hairColor: pick('hairColor'), top: pick('top'), topColor: pick('topColor'), hat: pick('hat'), scarf: pick('scarf') });
          }}
        >
          Surprise me
        </button>
      </div>
      <div className="closet">
        {!profile && <p className="hint">Pick a name and an outfit. Your friends will see you like this.</p>}
        <div className="row">
          <label>
            Name
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="What friends call you" />
          </label>
          <label>
            City
            <input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} placeholder="Where gifts reach you" />
          </label>
        </div>
        {ROWS.map((row) => (
          <div key={row.key} className="closet-row">
            <span className="label">{row.label}</span>
            <div className="options">
              {(AVATAR_OPTIONS[row.key] as readonly string[]).map((v) =>
                row.kind === 'color' && v !== 'none' ? (
                  <button key={v} type="button" className={`swatch ${look[row.key] === v ? 'on' : ''}`} style={{ background: v }} aria-label={`${row.label} ${v}`} onClick={() => setLook({ ...look, [row.key]: v })} />
                ) : (
                  <button key={v} type="button" className={`word ${look[row.key] === v ? 'on' : ''}`} onClick={() => setLook({ ...look, [row.key]: v })}>
                    {WORDS[v] ?? v}
                  </button>
                ),
              )}
            </div>
          </div>
        ))}
        <button className="btn red big" disabled={busy || !name.trim() || !city.trim()} onClick={save}>
          {busy ? 'Saving…' : profile ? 'Save my look' : 'Move in'}
        </button>
        {(!name.trim() || !city.trim()) && <span className="hint move-hint">Type your name and city to {profile ? 'save' : 'move in'}.</span>}
        <button hidden>
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
