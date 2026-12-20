import { useState, type ReactNode } from 'react';
import { currentUser, mockUsers } from './mock-api';

/** Local preview only: switch between pretend friends to see each person's view. */
export default function MockBar({ children }: { children: (userId: string) => ReactNode }) {
  const [user, setUser] = useState(currentUser().id);
  return (
    <>
      <div className="mockbar">
        Local preview, viewing as
        <select
          value={user}
          onChange={(e) => {
            localStorage.setItem('mockUser', e.target.value);
            setUser(e.target.value);
          }}
        >
          {mockUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.city})
            </option>
          ))}
        </select>
        <button className="ghost small" onClick={() => { localStorage.removeItem('mockStore'); location.reload(); }}>
          Reset
        </button>
      </div>
      {children(user)}
    </>
  );
}
