import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getUrl, uploadData } from 'aws-amplify/storage';
import { api } from '../api';
import { Parcel, Plus } from '../ui/Icons';

/** Shrink a phone photo to at most 1280px JPEG before it goes to Amazon S3. */
export async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that photo.'))), 'image/jpeg', 0.82));
}

export function ProofPhoto({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getUrl({ path, options: { expiresIn: 3600 } })
      .then((r) => live && setUrl(r.url.toString()))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  const [big, setBig] = useState(false);
  // Escape closes the big photo first, before the cabin sees the key.
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setBig(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [big]);
  if (!url) return <div className="proof placeholder" />;
  return (
    <>
      <img className="proof zoomable" src={url} alt={alt} loading="lazy" title="Tap to see it big" onClick={(e) => { e.stopPropagation(); setBig(true); }} />
      {big &&
        createPortal(
          <div className="lightbox" role="dialog" aria-label={alt} onClick={() => setBig(false)}>
            <img src={url} alt={alt} />
            <button type="button" className="lightbox-close" aria-label="Close" onClick={() => setBig(false)}>Close</button>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Post your gift: snap or pick a photo as proof, add a line, drop it in the mailbox. */
export function SendGift({ groupId, toName, onSent }: { groupId: string; toName: string; onSent: (points: number) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setError('Pick a photo.');
    setError('');
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      let photoKey: string | undefined;
      if (file) {
        const blob = await compress(file);
        photoKey = `proofs/${groupId}/${crypto.randomUUID()}.jpg`;
        await uploadData({ path: photoKey, data: blob, options: { contentType: 'image/jpeg' } }).result;
      }
      const r = await api.shipped(groupId, { shipped: true, photoKey, caption });
      onSent(r.points);
    } catch (e) {
      setError((e as Error).message || 'Could not send. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="send-gift">
      <button type="button" className={`photo-drop ${preview ? 'has' : ''}`} onClick={() => input.current?.click()}>
        {preview ? <img src={preview} alt="Your gift" /> : (
          <>
            <Plus size={28} />
            <span>Add a photo of the parcel</span>
            <small>Needed: no photo, no post</small>
          </>
        )}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <label>
        Your note to them (it goes in the envelope with the photo)
        <input value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} placeholder={`Wrapped and on its way to ${toName}`} />
      </label>
      <button className="btn red big" disabled={busy || !preview} onClick={send}>
        <Parcel size={20} /> {busy ? 'Posting…' : 'Drop it in the mailbox'}
      </button>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
