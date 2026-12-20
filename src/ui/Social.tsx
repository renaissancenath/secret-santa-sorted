import { useState } from 'react';
import type { SocialAction, SocialView } from '../api';
import { playChime } from '../audio/music';

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

/**
 * Like or unlike, comments (add, delete, report), report and delete for anything people
 * post: good deeds, pledges in the stocking and thank-you notes. The parent does the
 * request in `act` and reloads; this only draws the controls.
 */
export default function SocialBar({
  item,
  mine,
  canDelete = mine,
  act,
  deleteWhat = 'post',
}: {
  item: SocialView;
  mine: boolean;
  canDelete?: boolean;
  act: (a: SocialAction) => Promise<void>;
  deleteWhat?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  const run = async (a: SocialAction) => {
    setBusy(true);
    setError('');
    try {
      await act(a);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="social">
      <div className="social-row">
        <button
          type="button"
          className={`like ${item.cheered ? 'on' : ''}`}
          disabled={busy}
          aria-pressed={item.cheered}
          onClick={async () => {
            if (await run({ action: 'cheer', on: !item.cheered })) if (!item.cheered) playChime();
          }}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.6 5c2.1 0 3.6 1.2 4.4 2.6h2C13.8 6.2 15.3 5 17.4 5 21 5 23 8.6 21.6 11.8 19.5 16.4 12 21 12 21z" fill="currentColor" />
          </svg>
          {item.cheered ? 'Liked' : 'Like'}
          {item.cheers > 0 && <b>{item.cheers}</b>}
        </button>
        <button type="button" className={`comment-toggle ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)}>
          Comment{item.comments.length > 0 && <b>{item.comments.length}</b>}
        </button>
        <span className="social-spacer" />
        {!mine && (
          <button type="button" className="report" disabled={busy || item.reported} title="Report something fake or unkind" onClick={() => run({ action: 'report' })}>
            {item.reported ? 'Reported' : 'Report'}
          </button>
        )}
        {canDelete &&
          (confirming ? (
            <span className="confirm-del">
              Delete this {deleteWhat}?
              <button type="button" className="danger" disabled={busy} onClick={() => run({ action: 'delete' })}>Delete</button>
              <button type="button" onClick={() => setConfirming(false)}>Keep</button>
            </span>
          ) : (
            <button type="button" className="delete" onClick={() => setConfirming(true)}>Delete</button>
          ))}
      </div>
      {open && (
        <div className="comments">
          {item.comments.length === 0 && <p className="hint">No comments yet. Say something kind.</p>}
          <ul>
            {item.comments.map((c) => (
              <li key={c.id}>
                <p>
                  <strong>{c.name}{c.mine ? ' (you)' : ''}</strong> {c.text}
                </p>
                <span className="comment-meta">
                  {ago(c.createdAt)}
                  {c.canDelete && (
                    <button type="button" disabled={busy} onClick={() => run({ action: 'deleteComment', commentId: c.id })}>Delete</button>
                  )}
                  {!c.mine && (
                    <button type="button" disabled={busy || c.reported} onClick={() => run({ action: 'reportComment', commentId: c.id })}>
                      {c.reported ? 'Reported' : 'Report'}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <form
            className="comment-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              if (await run({ action: 'comment', text: draft })) setDraft('');
            }}
          >
            <input value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder="Write a comment" />
            <button className="btn small" disabled={busy || !draft.trim()}>Send</button>
          </form>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
