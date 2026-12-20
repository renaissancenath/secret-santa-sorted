import type { ReactNode } from 'react';
import { Reveal } from '../ui/Reveal';
import DropoutDemo from './DropoutDemo';
import { Blanket, Bowl, Book, Envelope, Gift, Hat, Lock, Scroll, Scissors, Socks, Sweater, Teddy, Tree } from '../ui/Icons';

const STEPS = [
  { icon: Tree, title: 'Start', text: 'Name it, set a budget' },
  { icon: Envelope, title: 'Invite', text: 'Send one six-letter code' },
  { icon: Scroll, title: 'Wish', text: 'Everyone writes a list' },
  { icon: Hat, title: 'Draw', text: 'One tap, all fair' },
  { icon: Gift, title: 'Unwrap', text: 'See who you got' },
];

export default function Landing({ auth }: { auth: ReactNode }) {
  const toAuth = () => document.getElementById('join')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="landing">
      <section className="hero">
        <p className="kicker">A gift exchange for friends in different cities</p>
        <h1 className="display">
          Secret Santa,
          <br />
          <em>Sorted.</em>
        </h1>
        <p className="hero-sub">Five cities. One budget. Nobody knows who has whom, not even you.</p>
        <div className="hero-actions">
          <button className="btn red big" onClick={toAuth}>
            Start an exchange
          </button>
          <a className="btn ghost-light big" href="#how">
            How it works
          </a>
        </div>
        <div className="scroll-hint" aria-hidden="true">
          <span />
        </div>
      </section>

      <section id="how" className="band">
        <Reveal>
          <h2 className="section-title">
            Five steps, <em>no spreadsheets</em>
          </h2>
        </Reveal>
        <ol className="ornaments">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 120} className="ornament">
              <span className="string" />
              <span className="ball">
                <s.icon size={34} />
              </span>
              <strong>{s.title}</strong>
              <span>{s.text}</span>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="band split">
        <Reveal className="split-text">
          <p className="kicker dark">The tricky bit</p>
          <h2 className="section-title">
            Someone drops out on the 20th? <em>One arrow moves.</em>
          </h2>
          <ul className="ticks">
            <li>
              <Lock size={22} /> Only you see who you drew. The organiser doesn’t.
            </li>
            <li>
              <Hat size={22} /> Couples and flatmates never draw each other.
            </li>
            <li>
              <Gift size={22} /> A late dropout changes the fewest matches possible.
            </li>
          </ul>
        </Reveal>
        <Reveal delay={150} className="postcard">
          <DropoutDemo />
        </Reveal>
      </section>

      <section className="band kindness-band">
        <Reveal>
          <p className="kicker">Share the warmth</p>
          <h2 className="section-title light">
            One stocking for <em>someone who needs it</em>
          </h2>
          <p className="band-sub">
            Each exchange can fill a Kindness Stocking: blankets, sweaters, a hot meal, a book, a toy, pledged for a shelter or a family in your own city.
          </p>
        </Reveal>
        <Reveal delay={120} className="stocking-row">
          {[Blanket, Sweater, Socks, Bowl, Book, Teddy].map((I, i) => (
            <span key={i} className="drop" style={{ animationDelay: `${i * 0.35}s` }}>
              <I size={30} />
            </span>
          ))}
        </Reveal>
        <Reveal delay={240} className="zero-note">
          <Scissors size={22} />
          <span>
            <strong>No money this year?</strong> Set the budget to zero. Everyone makes something by hand instead.
          </span>
        </Reveal>
      </section>

      <section id="join" className="band join-band">
        <Reveal className="join-copy">
          <h2 className="section-title">
            Pull up a chair <em>by the fire</em>
          </h2>
          <p className="band-sub dark">Sign in with your email. It takes a minute.</p>
        </Reveal>
        <div className="auth-wrap">{auth}</div>
      </section>
    </div>
  );
}
