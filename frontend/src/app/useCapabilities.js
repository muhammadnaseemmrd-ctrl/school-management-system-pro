// What this account may do, kept current (INT-015, INT-016).
//
// Screens used to decide what to offer from the role alone, which is wrong twice: a nurse's or a
// counsellor's permission comes from a grant rather than a role, and a grant expires. So a menu
// went on offering an action for the rest of the session after the grant behind it had run out,
// and the refusal only arrived when somebody pressed it.
//
// This asks the server — the same rule its own doors use — and asks again at the moment the
// earliest grant runs out, so the menu stops offering the action at the same instant the server
// stops allowing it.

import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from '../utils/apiClient';

export default function useCapabilities() {
  const [state, setState] = useState({ loading: true, can: {}, role: null, expiresAt: null });
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await apiClient.get('/capabilities');
      setState({ loading: false, can: data.can || {}, role: data.role, expiresAt: data.expiresAt || null });
      return data;
    } catch {
      // A failure here must not hand out permissions nobody has: an empty set offers nothing.
      setState({ loading: false, can: {}, role: null, expiresAt: null });
      return null;
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Ask again when the earliest grant runs out, give or take a second, rather than trusting a menu
  // built when the page loaded.
  useEffect(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!state.expiresAt) return undefined;
    const ms = new Date(state.expiresAt).getTime() - Date.now() + 1000;
    if (ms <= 0) { load(); return undefined; }
    // setTimeout cannot hold more than about 24 days; anything further off is checked when the
    // person next loads the page anyway.
    if (ms > 2147483647) return undefined;
    timer.current = setTimeout(load, ms);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [state.expiresAt, load]);

  const may = useCallback((action) => !!state.can[action], [state.can]);

  return { ...state, may, refresh: load };
}
