import { useEffect, useRef, useState } from 'react';
import { askJingle, type HelpContext } from '../api';
import { Chat, Close, Hat, Send } from '../ui/Icons';

type Msg = { role: 'user' | 'assistant'; text: string };

let pageContext: HelpContext | undefined;
/** Pages tell Jingle what the user is looking at (budget, giftee's wishlist) for better answers. */
export const setJingleContext = (ctx: HelpContext | undefined) => {
  pageContext = ctx;
};

const CHIPS = ['How do I invite friends?', 'Who can see my wishlist?', 'Someone wants to drop out', 'Gift ideas in my budget', 'What is the Kindness Stocking?'];

/** Jingle, the helper elf: a chat window in the corner of every page. */
export default function ChatWidget({ context }: { context?: HelpContext }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'assistant', text: 'Hi, I’m Jingle. Stuck somewhere, or need a gift idea? Ask me anything about your exchange.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // Other parts of the app can open Jingle with a question, e.g. "gift ideas for Meera".
  useEffect(() => {
    const onAsk = (e: Event) => {
      setOpen(true);
      const q = (e as CustomEvent<string>).detail;
      if (q) send(q);
    };
    window.addEventListener('ask-jingle', onAsk);
    return () => window.removeEventListener('ask-jingle', onAsk);
  });

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy, open]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...msgs, { role: 'user' as const, text: q }];
    setMsgs(next);
    setInput('');
    setBusy(true);
    const reply = await askJingle(next.slice(1), context ?? pageContext);
    setMsgs([...next, { role: 'assistant', text: reply }]);
    setBusy(false);
  }

  return (
    <>
      <button className={`jingle-fab ${open ? 'hide' : ''}`} onClick={() => setOpen(true)} aria-label="Ask Jingle for help">
        <Hat size={26} />
        <span>Ask Jingle</span>
      </button>
      {open && (
        <div className="jingle" role="dialog" aria-label="Jingle, your helper">
          <header>
            <span className="jingle-avatar">
              <Hat size={22} />
            </span>
            <div>
              <strong>Jingle</strong>
              <small>Your helper elf</small>
            </div>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
              <Close size={20} />
            </button>
          </header>
          <div className="jingle-msgs" ref={list}>
            {msgs.map((m, i) => (
              <p key={i} className={`bubble ${m.role}`}>
                {m.text}
              </p>
            ))}
            {busy && (
              <p className="bubble assistant typing" aria-label="Jingle is typing">
                <i />
                <i />
                <i />
              </p>
            )}
            {msgs.length < 3 && (
              <div className="chips">
                {CHIPS.map((c) => (
                  <button key={c} onClick={() => send(c)}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
          <form
            className="jingle-input"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <Chat size={18} className="muted-icon" />
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type a question…" maxLength={500} aria-label="Your question" />
            <button className="icon-btn send" disabled={busy || !input.trim()} aria-label="Send">
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export const askJingleAbout = (question: string) => window.dispatchEvent(new CustomEvent('ask-jingle', { detail: question }));
