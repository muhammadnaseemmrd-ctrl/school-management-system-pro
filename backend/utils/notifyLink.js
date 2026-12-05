// Puts a notification's link into a shape that works wherever it is opened.
//
// Links are written in several styles across the controllers — '#/care', '/teacher#/registrar',
// '/admin?tab=syncDesk', '/admin/dashboard#/finance' — because the notification is written once
// and may go to several roles. The in-app bell has a resolver that copes with all of them. A Web
// Push notification does not: the service worker just calls client.navigate(url), so a bare
// '#/care' resolved against the site root and dropped the person on the landing page.
//
// So the shape is settled here, once, for the role the notification is actually going to:
//   '#/care'                   as a teacher  ->  '/teacher/dashboard#/care'
//   '/teacher#/registrar'      as a teacher  ->  '/teacher/dashboard#/registrar'
//   '/admin?tab=syncDesk'      as an admin   ->  '/admin/dashboard#/syncDesk'
// The tab name is left exactly as written: which screen a tab means per role is the frontend's
// business (notificationLink.js), and this must not start a second, drifting copy of that map.
// Anything that is not a dashboard address — /driver, /service/<token>, /app/... — is left alone.

const DASH_ROLES = new Set(['admin', 'teacher', 'student', 'parent']);

const normalise = (link, role) => {
  const raw = String(link || '').trim();
  if (!raw || !DASH_ROLES.has(role)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw;          // absolute URL: not ours to rewrite
  if (raw === '#' || raw === '#/') return `/${role}/dashboard`;

  // A bare hash: the role was never in the link, so it is the reader's own dashboard.
  if (raw.startsWith('#')) return `/${role}/dashboard#/${raw.replace(/^#\/?/, '')}`;
  if (!raw.startsWith('/')) return raw;

  const [pathAndQuery, hash = ''] = raw.split('#');
  const [path, query = ''] = pathAndQuery.split('?');
  const parts = path.split('/').filter(Boolean);
  if (!parts.length || !DASH_ROLES.has(parts[0])) return raw; // /app/..., /driver, /service/<token>
  if (parts.length > 1 && parts[1] !== 'dashboard') return raw;

  const tab = hash.replace(/^\/?/, '') || new URLSearchParams(query).get('tab') || '';
  return `/${parts[0]}/dashboard${tab ? `#/${tab}` : ''}`;
};

module.exports = { normalise };
