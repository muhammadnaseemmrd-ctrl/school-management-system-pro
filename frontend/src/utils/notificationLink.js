// Turns the link stored on a notification into a real address (INT-003, INT-014).
//
// The server writes links in several shapes ('#/care', '/admin?tab=safetyDesk', '/student#/record',
// '/admin/dashboard#/staff'), and dashboards name some screens differently per role, so it is fixed
// in one place here.
//
// From M01 there are two kinds of address: the dashboard hashes people's stored notifications
// already point at, and the canonical /app tree. Both resolve. A stored link is never rewritten —
// it is a record of what somebody was told — so a link written last term keeps opening, and
// canonicalise() exists for anything that wants to send a person to the new address instead.

import { LEGACY_TO_CANONICAL, mayOpen } from '../app/routes';
import { DEFAULT_TAB, canonicalTab, isTabOf } from '../app/dashboardTabs';

const DASH_ROLES = ['admin', 'teacher', 'student', 'parent'];

export function resolveNotificationLink(link, role) {
  if (!link || typeof link !== 'string') return null;
  let url;
  try { url = new URL(link, window.location.origin); } catch { return null; }
  if (url.origin !== window.location.origin) return null; // never send someone to another site from a notification

  // A link that is already canonical is honoured as written, once the person may open it.
  if (url.pathname === '/app' || url.pathname.startsWith('/app/')) {
    if (role && !mayOpen(url.pathname, role)) return null;
    return { path: url.pathname, hash: url.hash, search: url.search };
  }

  const first = url.pathname.split('/').filter(Boolean)[0];
  const rest = url.pathname.split('/').filter(Boolean);

  // Pages that are not a dashboard (for example /driver) are kept as written.
  if (first && !DASH_ROLES.includes(first)) return { path: url.pathname, hash: url.hash, search: url.search };
  if (rest.length > 1 && rest[1] !== 'dashboard') return { path: url.pathname, hash: url.hash, search: url.search };

  // Whose dashboard the link names, and whose dashboard the reader can actually open. A link is
  // written once for a notification that may go to several roles, so the two often differ: a
  // decision on a leave request is sent to the family and to the staff member who asked for it,
  // off one '{ parent, student, default }' link. Sending a teacher to /admin/dashboard is a dead
  // end — the reader's own dashboard is the only honest destination.
  const named = DASH_ROLES.includes(first) ? first : null;
  const dashRole = role && DASH_ROLES.includes(role) ? role : named;
  if (!dashRole) return null;

  let tab = url.hash.replace(/^#\/?/, '') || url.searchParams.get('tab') || '';
  tab = canonicalTab(dashRole, tab);

  // A tab the reader's dashboard does not have is dropped rather than written into the address:
  // an unrecognised hash left them on whichever tab they happened to be on, so the notification
  // looked as though clicking it had done nothing at all.
  if (tab && !isTabOf(dashRole, tab)) tab = named && named !== dashRole ? DEFAULT_TAB[dashRole] || '' : '';

  return { path: `/${dashRole}/dashboard`, hash: tab ? `#/${tab}` : '', search: '' };
}

/**
 * The canonical address for a resolved dashboard screen, or null when that screen has no address
 * yet (INT-003). Used to offer a person the new route; never used to rewrite what was stored.
 *
 * Routes that name a record — a class, a child — need that record's id, so they are only returned
 * when one is supplied.
 */
export function canonicalise(link, role, ids = {}) {
  const resolved = resolveNotificationLink(link, role);
  if (!resolved) return null;
  if (resolved.path.startsWith('/app')) return resolved;

  const r = resolved.path.split('/').filter(Boolean)[0];
  const tab = (resolved.hash || '').replace(/^#\/?/, '');
  if (!r || !tab) return null;

  const target = LEGACY_TO_CANONICAL[`${r}#${tab}`];
  if (!target) return null;

  const [base, search] = target.split('?');
  const filled = base.replace(/:(\w+)/g, (_, k) => ids[k] || '');
  if (filled.includes('//') || filled.endsWith('/')) return null;   // an id was needed and not given
  if (role && !mayOpen(filled, role)) return null;
  return { path: filled, hash: '', search: search ? `?${search}` : '' };
}
