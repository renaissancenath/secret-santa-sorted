import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Authenticator } from '@aws-amplify/ui-react';
import Home from './Home';
import GroupPage from './GroupPage';
import Snow from './Snow';

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.replace(/^#/, '') || '/';
}

export const go = (path: string) => {
  window.location.hash = path;
};

function Landing() {
  return (
    <div className="landing">
      <h1>
        Secret Santa, <em>Sorted</em>
      </h1>
      <p className="lede">
        A gift exchange for friends who are spread across cities. Set a budget, keep wishlists private, and let
        everyone find out who they drew. If someone drops out after the draw, we quietly fix it without spoiling
        anyone's surprise.
      </p>
      <ul className="landing-points">
        <li>🎯 A fair draw that respects couples and other off-limits pairs</li>
        <li>🤫 Not even the organiser can see who has whom</li>
        <li>📦 Your Santa sees your wishlist and where to ship it, nobody else does</li>
        <li>🧩 Late dropout? Only the fewest possible people get a new match</li>
      </ul>
    </div>
  );
}

const MockBar = lazy(() => import('./dev/MockBar'));

function Shell({ who, action, route }: { who: ReactNode; action: ReactNode; route: string }) {
  const groupMatch = route.match(/^\/g\/([\w-]+)/);
  const joinMatch = route.match(/^\/join\/(\w+)/);
  return (
    <div className="shell">
      <header className="topbar">
        <a href="#/" className="brand">
          🎁 Secret Santa, <em>Sorted</em>
        </a>
        <div className="who">
          {who}
          {action}
        </div>
      </header>
      <main>
        {groupMatch ? <GroupPage key={groupMatch[1]} groupId={groupMatch[1]} /> : <Home inviteCode={joinMatch?.[1]} />}
      </main>
      <footer className="foot">Runs on AWS Amplify, Amazon Cognito, API Gateway, AWS Lambda and Amazon DynamoDB.</footer>
    </div>
  );
}

export default function App() {
  const route = useHashRoute();

  if (import.meta.env.VITE_MOCK) {
    return (
      <>
        <Snow />
        <Suspense fallback={null}>
          <MockBar>{(who) => <Shell key={who} route={route} who={<span>Local preview</span>} action={null} />}</MockBar>
        </Suspense>
      </>
    );
  }

  return (
    <>
      <Snow />
      <Authenticator.Provider>
        <Authenticator
          signUpAttributes={['preferred_username']}
          components={{ Header: Landing }}
          formFields={{ signUp: { preferred_username: { label: 'Your name', placeholder: 'What friends call you' } } }}
        >
          {({ signOut, user }) => (
            <Shell
              route={route}
              who={<span>{user?.signInDetails?.loginId}</span>}
              action={
                <button className="ghost" onClick={signOut}>
                  Sign out
                </button>
              }
            />
          )}
        </Authenticator>
      </Authenticator.Provider>
    </>
  );
}
