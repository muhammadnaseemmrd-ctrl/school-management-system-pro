// The strip across the top that never lets anybody forget whose account they are in.
//
// Somebody from the group office using a school account is an unusual situation, and the commonest way it goes
// wrong is that they forget. So this sits above everything, says whose account it is, says that nothing they do is
// real yet, and offers the way out. It is deliberately loud.

import React, { useEffect, useState } from 'react';
import { LogOut, UserCog } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';

// The acting claim rides in the token, so the banner needs no extra request to know it should be there.
export const readActing = () => {
  try {
    const raw = localStorage.getItem('accessToken');
    if (!raw) return null;
    const body = JSON.parse(atob(raw.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return body?.actingAs?.sessionId ? body.actingAs : null;
  } catch (e) { return null; }
};

export default function ActingBanner() {
  const [acting] = useState(readActing);
  const [held, setHeld] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!acting) return undefined;
    let live = true;
    const count = () => apiClient.get('/acting/changes?state=waiting')
      .then((r) => { if (live) setHeld(r.data.waiting || 0); })
      .catch(() => {});
    count();
    const t = setInterval(count, 30000);
    return () => { live = false; clearInterval(t); };
  }, [acting]);

  if (!acting) return null;

  const leave = async () => {
    setLeaving(true);
    try { await apiClient.post('/acting/stop'); } catch (e) { /* the session may already be closed */ }
    localStorage.removeItem('accessToken'); localStorage.removeItem('refreshToken');
    Object.keys(localStorage).filter((k) => k.startsWith('aulensia-cache:') || k.endsWith('ActiveTab') || k === 'aulensia-profile').forEach((k) => localStorage.removeItem(k));
    window.location.assign('/director/login');
  };

  return (
    <div role="status" className="sticky top-0 z-[60] w-full" style={{ background: '#7c2d12' }}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
        <UserCog aria-hidden="true" className="h-4 w-4 shrink-0" style={{ color: '#fed7aa' }} />
        <p className="min-w-0 flex-1 text-sm font-bold" style={{ color: '#ffffff' }}>
          You are using this account as {acting.directorName || 'the group office'}.
          <span className="ms-2 font-normal" style={{ color: '#fed7aa' }}>
            Nothing you change happens until the account&rsquo;s owner approves it
            {held > 0 ? ` — ${held} waiting for them now` : ''}. Care records and safeguarding are closed to you.
          </span>
        </p>
        <button
          type="button" onClick={leave} disabled={leaving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black"
          style={{ background: '#ffffff', color: '#7c2d12' }}
        >
          <LogOut className="h-3.5 w-3.5" /> {leaving ? 'Leaving…' : 'Leave this account'}
        </button>
      </div>
    </div>
  );
}
