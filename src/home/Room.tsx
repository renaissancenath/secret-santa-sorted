import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type GroupView, type HomeData, type Leaderboard, type MailItem } from '../api';
import { SPOT_LABEL, type Spot } from './spots';
import House3D, { isSurface, type Goal, type SurfaceSpot } from './House3D';
import Laptop, { GoodDeeds, SleighCatch, type LaptopTab } from './Laptop';
import ChatWidget from '../chat/ChatWidget';
import { isPlaying, onMusicChange, startMusic, stopMusic } from '../audio/music';
import Avatar from './Avatar';
import Wardrobe from './Wardrobe';
import Home, { daysUntil, money, openExchange } from '../Home';
import GroupPage from '../GroupPage';
import { GiftWall, KindnessStocking, MyWishlist, OrganiserPanel, RevealBoard, RevealCard } from '../GroupPage';
import { ProofPhoto, SendGift } from './Photos';
import { DEFAULT_AVATAR } from '../../amplify/functions/santa-api/avatar';
import { playChime, playBell } from '../audio/music';
import Confetti from '../ui/Confetti';
import { Close, Envelope, Gift, Hat, Parcel, People, Scroll, Stocking, Tree, Door, Arrow } from '../ui/Icons';

export const toast = (text: string) => window.dispatchEvent(new CustomEvent('santa-toast', { detail: text }));

const DOCK: { spot: Spot; icon: (p: { size?: number }) => ReactNode }[] = [
  { spot: 'mailbox', icon: Envelope },
  { spot: 'desk', icon: Scroll },
  { spot: 'tree', icon: Tree },
  { spot: 'fireplace', icon: Stocking },
  { spot: 'board', icon: People },
  { spot: 'wardrobe', icon: Hat },
  { spot: 'door', icon: Door },
];

export default function Room({ inviteCode, groupId: routeGroup }: { inviteCode?: string; groupId?: string }) {
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState('');
  const [goal, setGoal] = useState<Goal>({ spot: null, n: 0 });
  const [panel, setPanel] = useState<SurfaceSpot | null>(null);
  const [laptopTab, setLaptopTab] = useState<LaptopTab | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | undefined>(undefined);
  const [musicOn, setMusicOn] = useState(isPlaying());
  const lastUnread = useRef<number | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);

  const load = useCallback(() => api.home().then(setHome).catch((e) => setError(e.message)), []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  // First visit: open the wardrobe so they can make their avatar. With an invite link: go to the door.
  useEffect(() => {
    if (!home) return;
    if (!home.profile) walkTo('wardrobe');
    else if (inviteCode) walkTo('door');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home === null]);

  useEffect(() => {
    const on = (e: Event) => {
      setToastText((e as CustomEvent<string>).detail);
      setBurst(Date.now());
      playChime();
      setTimeout(() => setToastText(null), 3200);
    };
    window.addEventListener('santa-toast', on);
    return () => window.removeEventListener('santa-toast', on);
  }, []);

  function walkTo(spot: Spot) {
    if (spot === 'music') {
      if (isPlaying()) stopMusic();
      else startMusic();
      return;
    }
    if (spot === 'tree') {
      setLaptopTab('exchanges');
      setOpenGroup(null);
      spot = 'desk';
    }
    setPanel(null);
    setGoal((g) => ({ spot, n: g.n + 1 }));
  }

  // Inside the house there are no corner buttons: the music box and Jingle the robot live in the room.
  useEffect(() => {
    document.body.classList.add('in-house');
    const off = onMusicChange(setMusicOn);
    const onAsk = (e: Event) => {
      setQuestion((e as CustomEvent<string>).detail);
      walkTo('robot');
    };
    window.addEventListener('ask-jingle', onAsk);
    // Exchanges open inside the laptop's window, never on a page of their own.
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      setOpenGroup(id);
      setLaptopTab('exchanges');
      setPanel((p) => {
        if (p !== 'desk') setGoal((g) => ({ spot: 'desk', n: g.n + 1 }));
        return p;
      });
      load();
    };
    window.addEventListener('open-exchange', onOpen);
    return () => {
      document.body.classList.remove('in-house');
      off();
      window.removeEventListener('ask-jingle', onAsk);
      window.removeEventListener('open-exchange', onOpen);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // An old #/g/<id> link (for example from a shared message) opens that exchange on the laptop.
  useEffect(() => {
    if (!routeGroup || !home) return;
    openExchange(routeGroup, true);
    window.history.replaceState(null, '', '#/');
  }, [routeGroup, home === null]);

  const look = home?.profile?.avatar ?? DEFAULT_AVATAR;
  const welcomeKey = `welcomeRead:${home?.profile?.userId ?? ''}`;
  const [welcomeRead, setWelcomeRead] = useState(() => !!localStorage.getItem(welcomeKey));
  useEffect(() => setWelcomeRead(!!localStorage.getItem(welcomeKey)), [welcomeKey]);
  const unread = (home?.mail.filter((m) => m.kind !== 'todo').length ?? 0) + (home?.profile && !welcomeRead ? 1 : 0);
  // A bell rings when new mail arrives.
  useEffect(() => {
    if (!home) return;
    if (lastUnread.current !== null && unread > lastUnread.current) playBell();
    lastUnread.current = unread;
  }, [unread, home]);
  const done = () => {
    load();
  };

  return (
    <div className={`room-page ${panel ? "using" : ""}`}>
      <Confetti fire={burst} />
      <div className="hud">
        <button className="me-chip" onClick={() => walkTo('wardrobe')}>
          <span className="mini">
            <Avatar look={look} size={34} />
          </span>
          <span>
            <strong>{home?.profile?.name ?? 'Welcome'}</strong>
            <small>{home?.stats.level ?? 'Snowflake'}</small>
          </span>
        </button>
        <button className="points-chip" onClick={() => walkTo('board')} title="Leaderboard">
          <b>{home?.stats.points ?? 0}</b>
          <small>points</small>
        </button>
        {home && home.groups.length > 0 && <NextDate home={home} />}
      </div>

      <House3D
        goal={goal}
        active={panel}
        canLeave={!(panel === 'wardrobe' && !home?.profile)}
        onPick={walkTo}
        onArrive={(spot) => {
          if (isSurface(spot)) setPanel(spot);
        }}
        onLeave={() => {
          if (panel === 'wardrobe' && !home?.profile) return;
          setPanel(null);
          setQuestion(undefined);
        }}
        unread={unread}
        presents={home?.groups.length ?? 0}
        labels={SPOT_LABEL}
        musicOn={musicOn}
        renderSurface={(s) =>
          !home ? null : s === 'desk' ? (
            <Laptop tab={laptopTab} setTab={setLaptopTab} home={home}>
              {laptopTab === 'letters' && <Desk home={home} onChange={done} />}
              {laptopTab === 'exchanges' &&
                (openGroup ? (
                  <div className="os-pad in-laptop">
                    <GroupPage key={openGroup} groupId={openGroup} onBack={() => { setOpenGroup(null); load(); }} />
                  </div>
                ) : (
                  <TreePanel home={home} onNew={() => setLaptopTab('letters')} />
                ))}
              {laptopTab === 'join' && (
                <div className="os-pad">
                  <h3>Join a friend's exchange</h3>
                  <p className="hint">Got a six-letter code from a friend? Type it here.</p>
                  <Home only="join" inviteCode={inviteCode} profile={home.profile} />
                </div>
              )}
              {laptopTab === 'top' && <Board home={home} />}
              {laptopTab === 'deeds' && <GoodDeeds onPosted={(p) => { toast(`Thank you for spreading warmth. +${p} points`); load(); }} />}
              {laptopTab === 'games' && <SleighCatch />}
            </Laptop>
          ) : s === 'mailbox' ? (
            <div className="paper-surface">
              <h2 className="surface-title">Mailbox</h2>
              <Mailbox
                home={home}
                onChange={done}
                goDesk={() => walkTo('desk')}
                welcome={!!home.profile}
                welcomeRead={welcomeRead}
                onWelcomeRead={() => {
                  localStorage.setItem(welcomeKey, '1');
                  setWelcomeRead(true);
                }}
              />
            </div>
          ) : s === 'wardrobe' ? (
            <div className="mirror-surface">
              <h2 className="surface-title">{home.profile ? 'Wardrobe' : 'Make yourself at home'}</h2>
              <Wardrobe
                profile={home.profile}
                onSaved={(first) => {
                  load();
                  if (first) {
                    toast('Welcome home! There is a letter for you in the mailbox.');
                    setPanel(null);
                    setGoal((g) => ({ spot: 'home', n: g.n + 1 }));
                  } else toast('Looking festive.');
                }}
              />
            </div>
          ) : s === 'board' ? (
            <div className="cork-surface">
              <Board home={home} />
            </div>
          ) : s === 'fireplace' ? (
            <div className="card-surface">
              <h2 className="surface-title">Kindness Stocking</h2>
              <Fireplace home={home} onChange={done} />
            </div>
          ) : (
            <div className="robot-surface">
              <ChatWidget embedded initial={question} context={{ name: home.profile?.name }} />
            </div>
          )
        }
      />
      {!panel && home && unread > 0 && <div className="mail-banner">You've got mail. Head out the front door to the mailbox.</div>}

      {error && <p className="error on-dark">{error}</p>}
      {toastText && <div className="toast">{toastText}</div>}
    </div>
  );
}

function NextDate({ home }: { home: HomeData }) {
  const upcoming = home.groups
    .map((g) => ({ g, d: daysUntil(g.exchangeDate) }))
    .filter((x) => x.d >= 0)
    .sort((a, b) => a.d - b.d)[0];
  if (!upcoming) return null;
  return (
    <button type="button" className="date-chip" onClick={() => openExchange(upcoming.g.id, true)}>
      <b>{upcoming.d}</b>
      <small>{upcoming.d === 1 ? 'day' : 'days'} to {upcoming.g.name}</small>
    </button>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Close size={20} />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}

function useGroup(groupId: string | null) {
  const [view, setView] = useState<GroupView | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!groupId) return;
    api.group(groupId).then(setView).catch((e) => setError(e.message));
  }, [groupId]);
  useEffect(() => {
    setView(null);
    load();
  }, [load]);
  return { view, error, reload: load };
}

function GroupPicker({ home, value, onPick, filter }: { home: HomeData; value: string | null; onPick: (id: string) => void; filter?: (g: HomeData['groups'][number]) => boolean }) {
  const groups = home.groups.filter((g) => g.active && (!filter || filter(g)));
  if (groups.length <= 1) return null;
  return (
    <div className="picker">
      {groups.map((g) => (
        <button key={g.id} className={value === g.id ? 'on' : ''} onClick={() => onPick(g.id)}>
          {g.name}
        </button>
      ))}
    </div>
  );
}

const firstActive = (home: HomeData, filter?: (g: HomeData['groups'][number]) => boolean) =>
  home.groups.find((g) => g.active && (!filter || filter(g)))?.id ?? null;

/* ---------------- Mailbox ---------------- */
function Mailbox({
  home,
  onChange,
  goDesk,
  welcome,
  welcomeRead,
  onWelcomeRead,
}: {
  home: HomeData;
  onChange: () => void;
  goDesk: () => void;
  welcome: boolean;
  welcomeRead: boolean;
  onWelcomeRead: () => void;
}) {
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [open, setOpen] = useState<MailItem | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);

  if (welcomeOpen) {
    return (
      <div>
        <button className="back-link" onClick={() => setWelcomeOpen(false)}>
          ← All letters
        </button>
        <WelcomeLetter name={home.profile?.name ?? 'friend'} />
      </div>
    );
  }

  if (open) {
    return (
      <div>
        <button className="back-link" onClick={() => setOpen(null)}>
          ← All letters
        </button>
        <Letter item={open} onChange={onChange} />
      </div>
    );
  }

  return (
    <div>
      <div className="tabs-row">
        <button className={tab === 'in' ? 'on' : ''} onClick={() => setTab('in')}>
          Letters in
        </button>
        <button className={tab === 'out' ? 'on' : ''} onClick={() => setTab('out')}>
          Send a gift
        </button>
      </div>
      {tab === 'in' ? (
        home.mail.length || welcome ? (
          <ul className="envelopes">
            {welcome && (
              <li>
                <button
                  className={`envelope welcome ${welcomeRead ? 'read' : ''}`}
                  onClick={() => {
                    setWelcomeOpen(true);
                    onWelcomeRead();
                  }}
                >
                  <span className="seal"><Gift size={20} /></span>
                  <span className="env-text">
                    <strong>Welcome to your new home!</strong>
                    <small>From Jingle, your robot helper</small>
                  </span>
                  <Arrow size={18} />
                </button>
              </li>
            )}
            {home.mail.map((m, i) => (
              <li key={m.id} style={{ animationDelay: `${i * 70}ms` }}>
                <button className={`envelope ${m.kind}`} onClick={() => (m.kind === 'todo' ? goDesk() : setOpen(m))}>
                  <span className="seal">{m.kind === 'incoming' ? <Parcel size={20} /> : m.kind === 'todo' ? <Scroll size={20} /> : <Gift size={20} />}</span>
                  <span className="env-text">
                    <strong>{m.text}</strong>
                    <small>{m.groupName}</small>
                  </span>
                  <Arrow size={18} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-note">The mailbox is empty. Letters arrive here when names are drawn.</p>
        )
      ) : (
        <SendTab home={home} onChange={onChange} />
      )}
    </div>
  );
}

function WelcomeLetter({ name }: { name: string }) {
  return (
    <div className="welcome-letter">
      <p className="dear">Dear {name},</p>
      <p>Welcome to your cottage. This is where your Secret Santa lives this winter. Here is how it works:</p>
      <ol>
        <li><b>The laptop</b> on the writing desk runs SantaOS. Click an app: start an exchange with friends in any city, set a budget, join with a friend's code, write your letter to Santa, see Top Santas, play Sleigh Catch, or search anything in the Sleigh Browser.</li>
        <li><b>Names get drawn.</b> A letter with the name of the person you're gifting arrives here in the mailbox. Nobody else sees it, not even the organiser.</li>
        <li><b>Send your gift</b> for real, then come back to the mailbox, write a note and add a photo as proof. Your friend gets it with a bell ring.</li>
        <li><b>The fireplace</b> holds the Kindness Stocking: promise blankets or meals for people who need them, then add a photo of the handover. Only handovers with a photo count. On the laptop, <b>Good Deeds</b> is where everyone shares kind things they did, always with a photo.</li>
        <li><b>The music box</b> on the little table plays Christmas music. The <b>wardrobe</b> changes your outfit. The clock by the sofa counts down to Christmas morning.</li>
      </ol>
      <p>Stuck anywhere? Walk up to me, the little robot floating around your home, and press E to talk or P to give me a pat. I'm always happy to help.</p>
      <p className="sign">Merry Christmas,<br />Jingle</p>
    </div>
  );
}

function Letter({ item, onChange }: { item: MailItem; onChange: () => void }) {
  const { view, reload } = useGroup(item.groupId);
  if (!view) return <div className="loader"><Envelope size={40} /></div>;
  if (item.kind === 'reveal') return <RevealBoard view={view} />;
  if (item.kind === 'incoming') {
    return (
      <div className="incoming-letter">
        <p className="letter-line">A gift for you is on its way. Your Santa sent this:</p>
        {view.mySanta?.proofKey ? <ProofPhoto path={view.mySanta.proofKey} alt="Your incoming gift" /> : <Parcel size={60} />}
        <p className="hint">You’ll find out who sent it on {new Date(`${view.group.exchangeDate}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.</p>
      </div>
    );
  }
  if (!view.myMatch) return <p className="hint">This letter has no match in it.</p>;
  return (
    <RevealCard
      groupId={view.group.id}
      match={view.myMatch}
      budget={view.group.budget}
      currency={view.group.currency}
      busy={false}
      onShipped={async (s) => {
        await api.shipped(view.group.id, { shipped: s });
        reload();
        onChange();
      }}
      onSent={(p) => {
        toast(`Posted to the gift wall. +${p} points`);
        reload();
        onChange();
      }}
    />
  );
}

function SendTab({ home, onChange }: { home: HomeData; onChange: () => void }) {
  const drawn = (g: HomeData['groups'][number]) => g.status === 'drawn';
  const [groupId, setGroupId] = useState<string | null>(firstActive(home, drawn));
  const { view, reload } = useGroup(groupId);
  if (!groupId) return <p className="empty-note">Once names are drawn, you’ll send your gift from here.</p>;
  return (
    <div>
      <GroupPicker home={home} value={groupId} onPick={setGroupId} filter={drawn} />
      {!view ? (
        <div className="loader"><Parcel size={40} /></div>
      ) : !view.myMatch ? (
        <p className="hint">You don’t have a match in this exchange.</p>
      ) : !view.myMatch.openedAt ? (
        <p className="hint">Open your letter first to see who you’re buying for.</p>
      ) : view.myMatch.shippedAt ? (
        <div className="sent-done">
          <span className="sent-stamp"><Parcel size={18} /> Sent to {view.myMatch.name}</span>
          {view.myMatch.proofKey && <ProofPhoto path={view.myMatch.proofKey} alt="Your gift" />}
        </div>
      ) : (
        <>
          <p className="letter-line">
            Sending to <span className="hand-name small">{view.myMatch.name}</span> in {view.myMatch.city}
          </p>
          <SendGift
            groupId={groupId}
            toName={view.myMatch.name}
            onSent={(p) => {
              toast(`Posted to the gift wall. +${p} points`);
              reload();
              onChange();
            }}
          />
        </>
      )}
    </div>
  );
}

/* ---------------- Desk ---------------- */
function Desk({ home, onChange }: { home: HomeData; onChange: () => void }) {
  const [groupId, setGroupId] = useState<string | null>(firstActive(home));
  const [creating, setCreating] = useState(home.groups.length === 0);
  const { view, reload } = useGroup(creating ? null : groupId);

  return (
    <div>
      <div className="tabs-row">
        {home.groups.length > 0 && (
          <button className={!creating ? 'on' : ''} onClick={() => setCreating(false)}>
            My letters
          </button>
        )}
        <button className={creating ? 'on' : ''} onClick={() => setCreating(true)}>
          Start a new exchange
        </button>
      </div>
      {creating ? (
        <Home only="create" profile={home.profile} />
      ) : (
        <>
          <GroupPicker home={home} value={groupId} onPick={setGroupId} />
          {!view ? (
            <div className="loader"><Scroll size={40} /></div>
          ) : (
            <>
              <MyWishlist
                key={view.me.wishlist.join('|') + view.me.deliveryNote}
                groupId={view.group.id}
                me={view.me}
                zeroBudget={view.group.budget === 0}
                onSaved={() => {
                  toast('Letter sealed. Only your Santa can read it.');
                  reload();
                  onChange();
                }}
              />
              {view.isOrganizer && view.group.status === 'open' && (
                <OrganiserPanel
                  view={view}
                  busy={false}
                  onAddExclusion={async (giver, receiver, mutual) => {
                    await api.addExclusion(view.group.id, { giver, receiver, mutual });
                    reload();
                  }}
                  onRemoveExclusion={async (giver, receiver, mutual) => {
                    await api.removeExclusion(view.group.id, { giver, receiver, mutual });
                    reload();
                  }}
                  onDraw={async () => {
                    const r = await api.draw(view.group.id);
                    if (r.ok) toast(`Names drawn for ${r.matched}. Letters are in everyone’s mailbox.`);
                    else toast(`${r.reason} ${r.blockedNames.join(', ')}`);
                    reload();
                    onChange();
                  }}
                />
              )}
              {view.group.status === 'open' && (
                <p className="hint">
                  Invite code <b className="code-inline">{view.group.inviteCode}</b>. Share it so friends can join through their front door.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Tree ---------------- */
function TreePanel({ home, onNew }: { home: HomeData; onNew: () => void }) {
  if (!home.groups.length)
    return (
      <div className="os-pad">
        <p className="empty-note">No presents under the tree yet.</p>
        <button className="btn" onClick={onNew}>Start an exchange</button>
      </div>
    );
  return (
    <ul className="tags in-sheet os-pad">
      {home.groups.map((g, i) => {
        const d = daysUntil(g.exchangeDate);
        return (
          <li key={g.id} style={{ ['--tilt' as string]: `${(i % 2 ? 1 : -1) * (1 + (i % 3))}deg` }}>
            <button type="button" onClick={() => openExchange(g.id, true)} className="tag">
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
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Fireplace ---------------- */
function Fireplace({ home, onChange }: { home: HomeData; onChange: () => void }) {
  const [groupId, setGroupId] = useState<string | null>(firstActive(home));
  const { view, reload } = useGroup(groupId);
  if (!groupId) return <p className="empty-note">Your stocking hangs once you are in an exchange. Step back, walk to the desk and use the laptop to start one or join with a code.</p>;
  return (
    <div>
      <GroupPicker home={home} value={groupId} onPick={setGroupId} />
      {!view ? (
        <div className="loader"><Stocking size={40} /></div>
      ) : !view.kindness.cause && !view.isOrganizer ? (
        <p className="empty-note">This exchange hasn’t hung a stocking yet. Ask the organiser.</p>
      ) : (
        <KindnessStocking
          view={view}
          busy={false}
          onPledge={async (item, qty, photoKey) => {
            const r = await api.pledge(view.group.id, { item, qty, photoKey });
            toast(`Handover added. Thank you. +${r.points} points`);
            reload();
            onChange();
          }}
          onSetup={async (cause, goal) => {
            await api.setKindness(view.group.id, { cause, goal });
            reload();
          }}
          onDelivered={(p) => {
            toast(`Handover proved. +${p} points`);
            reload();
            onChange();
          }}
          onChanged={() => {
            reload();
            onChange();
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Notice board ---------------- */
function Board({ home }: { home: HomeData }) {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [tab, setTab] = useState<'top' | 'kind' | 'cities' | 'wall'>('top');
  const [groupId, setGroupId] = useState<string | null>(firstActive(home));
  const { view, reload: reloadWall } = useGroup(tab === 'wall' ? groupId : null);
  useEffect(() => {
    api.leaderboard().then(setBoard).catch(() => {});
  }, []);

  return (
    <div>
      <div className="tabs-row">
        <button className={tab === 'top' ? 'on' : ''} onClick={() => setTab('top')}>
          Top Santas
        </button>
        <button className={tab === 'kind' ? 'on' : ''} onClick={() => setTab('kind')}>
          Kindest
        </button>
        <button className={tab === 'cities' ? 'on' : ''} onClick={() => setTab('cities')}>
          Cities
        </button>
        <button className={tab === 'wall' ? 'on' : ''} onClick={() => setTab('wall')}>
          Gift wall
        </button>
      </div>
      {tab !== 'wall' && board && (
        <p className="world-note">
          Worldwide: everyone who plays Secret Santa, Sorted, in every exchange. {board.players} {board.players === 1 ? 'player' : 'players'} so far.
        </p>
      )}
      {tab === 'kind' ? (
        !board ? (
          <div className="loader"><People size={40} /></div>
        ) : board.kind.length === 0 ? (
          <p className="empty-note">No proved kindness yet anywhere. Hand something over with a photo, or post a good deed, and you are first.</p>
        ) : (
          <ol className="leaderboard">
            {board.kind.map((r) => (
              <li key={r.userId} className={r.isMe ? 'me' : ''}>
                <span className={`rank r${r.rank}`}>{r.rank}</span>
                <span className="mini"><Avatar look={r.avatar as never} size={30} /></span>
                <span className="who">
                  <strong>{r.name}{r.isMe ? ' (you)' : ''}</strong>
                  <small>{r.city ? `${r.city} · ` : ''}{r.pledges} handed over · {r.deeds} good deeds</small>
                </span>
                <b className="pts">{r.kindness}</b>
              </li>
            ))}
            {board.kindMe && board.kindMe.rank > 25 && (
              <li className="me">
                <span className="rank">{board.kindMe.rank}</span>
                <span className="who"><strong>You</strong></span>
                <b className="pts">{board.kindMe.kindness}</b>
              </li>
            )}
          </ol>
        )
      ) : tab === 'cities' ? (
        !board ? (
          <div className="loader"><People size={40} /></div>
        ) : (
          <ol className="leaderboard">
            {board.cities.map((c) => (
              <li key={c.city} className={c.city.toLowerCase() === (home.profile?.city ?? '').trim().toLowerCase() ? 'me' : ''}>
                <span className={`rank r${c.rank}`}>{c.rank}</span>
                <span className="who">
                  <strong>{c.city}</strong>
                  <small>{c.players} {c.players === 1 ? 'player' : 'players'} · {c.kindness} kind acts</small>
                </span>
                <b className="pts">{c.points}</b>
              </li>
            ))}
          </ol>
        )
      ) : tab === 'top' ? (
        <>
          <div className="my-stats">
            <div><b>{home.stats.points}</b><small>points</small></div>
            <div><b>{home.stats.exchanges}</b><small>exchanges</small></div>
            <div><b>{home.stats.gifts}</b><small>gifts sent</small></div>
            <div><b>{home.stats.pledges}</b><small>kind pledges</small></div>
          </div>
          <p className="hint">Join exchanges, send gifts with a photo and fill Kindness Stockings to climb from Snowflake to Santa.</p>
          {!board ? (
            <div className="loader"><People size={40} /></div>
          ) : (
            <ol className="leaderboard">
              {board.top.map((r) => (
                <li key={r.userId} className={r.isMe ? 'me' : ''}>
                  <span className={`rank r${r.rank}`}>{r.rank}</span>
                  <span className="mini"><Avatar look={r.avatar as never} size={30} /></span>
                  <span className="who">
                    <strong>{r.name}{r.isMe ? ' (you)' : ''}</strong>
                    <small>{r.level}{r.city ? ` · ${r.city}` : ''} · {r.gifts} gifts · {r.exchanges} exchanges</small>
                  </span>
                  <b className="pts">{r.points}</b>
                </li>
              ))}
              {board.me && board.me.rank > 25 && (
                <li className="me">
                  <span className="rank">{board.me.rank}</span>
                  <span className="who"><strong>You</strong></span>
                  <b className="pts">{board.me.points}</b>
                </li>
              )}
            </ol>
          )}
        </>
      ) : !groupId ? (
        <p className="empty-note">Join an exchange to see its gift wall.</p>
      ) : (
        <>
          <GroupPicker home={home} value={groupId} onPick={setGroupId} />
          {view ? (view.posts.length ? <GiftWall view={view} onChanged={reloadWall} /> : <p className="empty-note">No gifts posted yet. Be the first: send yours from the mailbox.</p>) : <div className="loader"><Parcel size={40} /></div>}
        </>
      )}
    </div>
  );
}
