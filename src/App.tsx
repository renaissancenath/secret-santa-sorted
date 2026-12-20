import React, { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react';
import Room from './home/Room';
import GroupPage from './GroupPage';
import WinterScene from './scene/WinterScene';
import Intro from './landing/Intro';
import Landing from './landing/Landing';
import MusicButton from './ui/MusicButton';
import Garland from './ui/Garland';
import ChatWidget from './chat/ChatWidget';
import { Door } from './ui/Icons';

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.replace(/^#/, '') || '/';
}

export const go = (path: string) => {
  window.location.hash = path;
};

// Optional developer tooling kept outside the repository. Always empty in deployed builds.
const devTools = import.meta.glob('./dev/MockBar.tsx');
const MockBar = import.meta.env.MODE === 'mock' && devTools['./dev/MockBar.tsx'] ? lazy(devTools['./dev/MockBar.tsx'] as () => Promise<{ default: React.ComponentType<{ children: (who: string) => ReactNode }> }>) : null;

function Shell({ who, action, route }: { who: ReactNode; action: ReactNode; route: string }) {
  const groupMatch = route.match(/^\/g\/([\w-]+)/);
  const joinMatch = route.match(/^\/join\/(\w+)/);
  return (
    <div className={`shell ${groupMatch ? '' : 'at-home'}`}>
      <Garland />
      <header className="topbar">
        <a href="#/" className="brand">
          Secret Santa, <em>Sorted</em>
        </a>
        <div className="who">
          {who}
          {action}
        </div>
      </header>
      <main>
        {groupMatch ? <GroupPage key={groupMatch[1]} groupId={groupMatch[1]} /> : <Room inviteCode={joinMatch?.[1]} />}
      </main>
      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <span>Made for Winter Hacks 2026</span>
      <span className="aws">AWS Amplify · Amazon Cognito · API Gateway · AWS Lambda · Amazon DynamoDB · Amazon Bedrock</span>
    </footer>
  );
}

const authFields = {
  signUp: {
    preferred_username: { label: 'Your name', placeholder: 'What your friends call you', order: 1 },
    email: { order: 2 },
    password: { order: 3 },
    confirm_password: { order: 4 },
  },
};

function SignedInOrLanding({ route }: { route: string }) {
  const { authStatus, user, signOut } = useAuthenticator((c) => [c.authStatus, c.user]);
  if (authStatus === 'configuring') return <div className="loading-screen" />;
  if (authStatus === 'authenticated') {
    return (
      <>
        {route.startsWith('/g/') && <WinterScene lively={false} />}
        <Shell
          route={route}
          who={<span className="email">{user?.signInDetails?.loginId}</span>}
          action={
            <button className="btn ghost-light small" onClick={signOut}>
              <Door size={16} /> Sign out
            </button>
          }
        />
      </>
    );
  }
  return (
    <>
      <WinterScene lively />
      <Landing auth={<Authenticator signUpAttributes={['preferred_username']} formFields={authFields} initialState={route.startsWith('/join') ? 'signUp' : 'signIn'} />} />
      <Footer />
    </>
  );
}

export default function App() {
  const route = useHashRoute();
  const [intro, setIntro] = useState(() => !sessionStorage.getItem('introSeen'));

  return (
    <>
      {intro && <Intro onDone={() => setIntro(false)} />}
      {MockBar && route === '/landing' ? (
        <Authenticator.Provider>
          <WinterScene lively />
          <Landing auth={<Authenticator signUpAttributes={['preferred_username']} formFields={authFields} />} />
          <Footer />
        </Authenticator.Provider>
      ) : MockBar ? (
        <>
          <WinterScene lively={false} />
          <Suspense fallback={null}>
            <MockBar>{(who) => <Shell key={who} route={route} who={<span className="email">Local preview</span>} action={null} />}</MockBar>
          </Suspense>
        </>
      ) : (
        <Authenticator.Provider>
          <SignedInOrLanding route={route} />
        </Authenticator.Provider>
      )}
      <MusicButton />
      <ChatWidget />
    </>
  );
}
