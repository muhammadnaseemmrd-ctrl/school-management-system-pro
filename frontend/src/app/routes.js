// The canonical route registry (INT-001).
//
// Until now a screen had no address. `/admin/*` rendered one dashboard and the screen was chosen by
// a hash read once on mount, against a hand-written list that drifted — six screens went missing
// from it, and three dashboards never read the hash at all, so twenty-two screens could not be
// opened by any link. Nothing below a screen had an address of its own at all: no class, no
// activity, no child.
//
// This file is the one place that says what addresses exist, who may open them, and which legacy
// hash each one replaces. The router renders from it, the notification resolver resolves against
// it, and the tests check it — so the three cannot disagree. Adding a screen without adding it here
// makes the suite fail, which is the point.
//
// Nothing is moved. Every legacy hash keeps working, and every canonical route renders the screen
// that already exists. A person's stored notifications still open; the difference is that there is
// now an address to give them.

/**
 * Each route declares:
 *   path      the canonical address, with :params
 *   roles     who may open it at all
 *   permission  an optional named permission on top of the role
 *   legacy    the dashboard hash it replaces, as role#tab — the alias that must keep working
 *   screen    the dashboard screen it renders today (role + tab)
 *   title     what the breadcrumb says
 *   parent    the route above it, for breadcrumbs (INT-008)
 */
export const ROUTES = [
  // ── the learner's and teacher's work ─────────────────────────────────────────────────────────
  { path: '/app/learning', roles: ['teacher', 'student', 'admin'], title: 'Learning' },
  { path: '/app/learning/spaces', roles: ['teacher', 'student', 'admin'], parent: '/app/learning',
    title: 'Classes', screen: { teacher: 'students', student: 'homework', admin: 'classes' } },
  { path: '/app/learning/spaces/:spaceId', roles: ['teacher', 'student', 'admin'],
    parent: '/app/learning/spaces', title: 'Class' },
  { path: '/app/learning/spaces/:spaceId/activities', roles: ['teacher', 'student', 'admin'],
    parent: '/app/learning/spaces/:spaceId', title: 'Work',
    legacy: ['student#quizzes'], screen: { teacher: 'homework', student: 'quizzes', admin: 'assessments' },
    // ?type= narrows the same screen; the teacher's three legacy tabs all land here
    types: { homework: { teacher: 'homework' }, assessment: { teacher: 'assessments' },
             paper: { teacher: 'termPapers' } } },
  { path: '/app/learning/spaces/:spaceId/activities/:activityId', roles: ['teacher', 'student', 'admin'],
    parent: '/app/learning/spaces/:spaceId/activities', title: 'Activity' },
  { path: '/app/learning/spaces/:spaceId/resources', roles: ['teacher', 'student', 'admin'],
    parent: '/app/learning/spaces/:spaceId', title: 'Books',
    legacy: ['teacher#bookShelf'], screen: { teacher: 'bookShelf', admin: 'bookShelf', student: 'library' } },
  // ── the curriculum, the library and the plans between them (M03) ─────────────────────────────
  { path: '/app/curriculum', roles: ['admin', 'teacher'], title: 'Curriculum' },
  { path: '/app/curriculum/frameworks', roles: ['admin', 'teacher'], parent: '/app/curriculum',
    title: 'Frameworks' },
  { path: '/app/curriculum/frameworks/:frameworkId', roles: ['admin', 'teacher'],
    parent: '/app/curriculum/frameworks', title: 'Framework' },
  { path: '/app/library', roles: ['admin', 'teacher', 'student', 'parent'], title: 'Library' },
  { path: '/app/library/review', roles: ['admin', 'teacher'], parent: '/app/library',
    title: 'Library review' },
  // ── mastery and the daily review (M10) ──────────────────────────────────────────────────────
  { path: '/app/review', roles: ['student', 'teacher', 'admin'], title: 'Review' },
  { path: '/app/mastery/:studentId', roles: ['teacher', 'admin', 'parent'], title: 'What has been shown' },

  { path: '/app/support/passports', roles: ['admin', 'teacher'], title: 'How to talk with' },
  { path: '/app/support/delivered', roles: ['admin', 'teacher'], title: 'Support delivered' },
  { path: '/app/lessons', roles: ['admin', 'teacher'], title: 'Lesson plans' },
  { path: '/app/lessons/review', roles: ['admin', 'teacher'], parent: '/app/lessons',
    title: 'Plans to read' },

  { path: '/app/learning/review', roles: ['teacher', 'admin'], permission: null,
    parent: '/app/learning', title: 'Marking and review',
    legacy: ['teacher#omr', 'admin#omr'], screen: { teacher: 'omr', admin: 'omr' } },

  // ── a family's view of one child (INT-005): the child is in the address, not in a hidden state
  { path: '/app/children', roles: ['parent'], title: 'My children' },
  { path: '/app/children/:studentId', roles: ['parent'], parent: '/app/children', title: 'Child',
    screen: { parent: 'home' } },
  { path: '/app/children/:studentId/learning', roles: ['parent'], parent: '/app/children/:studentId',
    title: 'Learning', legacy: ['parent#quizzes'], screen: { parent: 'quizzes' } },
  { path: '/app/children/:studentId/school-life/timetable', roles: ['parent'],
    parent: '/app/children/:studentId', title: 'Class timetable',
    legacy: ['parent#timetable'], screen: { parent: 'timetable' } },
  { path: '/app/children/:studentId/fees', roles: ['parent'], parent: '/app/children/:studentId',
    title: 'Fees', legacy: ['parent#fees'], screen: { parent: 'fees' } },
  { path: '/app/children/:studentId/attendance', roles: ['parent'], parent: '/app/children/:studentId',
    title: 'Attendance', legacy: ['parent#attendance'], screen: { parent: 'attendance' } },

  // ── money ────────────────────────────────────────────────────────────────────────────────────
  { path: '/app/finance', roles: ['admin'], title: 'Money',
    legacy: ['admin#feesCenter'], screen: { admin: 'feesCenter' } },
  { path: '/app/finance/ledger', roles: ['admin'], parent: '/app/finance', title: 'School accounts',
    legacy: ['admin#accounts'], screen: { admin: 'accounts' } },

  // ── things waiting for a person ──────────────────────────────────────────────────────────────
  { path: '/app/approvals/pending', roles: ['teacher', 'admin'], title: 'Changes to approve',
    legacy: ['teacher#pendingChanges', 'admin#pendingChanges'],
    screen: { teacher: 'pendingChanges', admin: 'pendingChanges' } },

  // ── the group office ─────────────────────────────────────────────────────────────────────────
  { path: '/app/acting/sessions', roles: ['director'], title: 'Accounts used',
    legacy: ['director#sessions'], screen: { director: 'sessions' } },

  // ── documents ────────────────────────────────────────────────────────────────────────────────
  { path: '/app/studio/templates', roles: ['admin', 'teacher'], title: 'Document designs',
    legacy: ['admin#studio', 'teacher#studio'], screen: { admin: 'studio', teacher: 'studio' } },
];

/** Every legacy hash that must keep working, as `role#tab` -> canonical path. */
export const LEGACY_TO_CANONICAL = (() => {
  const m = {};
  for (const r of ROUTES) for (const l of r.legacy || []) m[l] = r.path;
  for (const r of ROUTES) {
    for (const [type, byRole] of Object.entries(r.types || {})) {
      for (const [role, tab] of Object.entries(byRole)) m[`${role}#${tab}`] = `${r.path}?type=${type}`;
    }
  }
  return m;
})();

/** The dashboard screen a canonical route still renders, for a given role. */
export const screenFor = (path, role) => {
  const base = String(path).split('?')[0];
  const route = ROUTES.find((r) => r.path === base);
  if (!route) return null;
  const q = String(path).includes('?type=') ? String(path).split('?type=')[1].split('&')[0] : null;
  if (q && route.types && route.types[q] && route.types[q][role]) return route.types[q][role];
  return (route.screen && route.screen[role]) || null;
};

/** May this role open this route at all (INT-013)? */
export const mayOpen = (path, role) => {
  const base = String(path).split('?')[0];
  const route = ROUTES.find((r) => matches(r.path, base));
  if (!route) return false;
  return route.roles.includes(role);
};

/** Does a concrete address match a route pattern with :params? */
export const matches = (pattern, actual) => {
  const a = pattern.split('/').filter(Boolean);
  const b = String(actual).split('?')[0].split('/').filter(Boolean);
  if (a.length !== b.length) return false;
  return a.every((seg, i) => seg.startsWith(':') || seg === b[i]);
};

/** The route whose pattern this address matches. */
export const routeFor = (actual) => ROUTES.find((r) => matches(r.path, actual)) || null;

/** The trail above a route, for breadcrumbs (INT-008). */
export const trail = (path) => {
  const out = [];
  let cur = routeFor(path);
  const guard = new Set();
  while (cur && !guard.has(cur.path)) {
    guard.add(cur.path);
    out.unshift(cur);
    cur = cur.parent ? ROUTES.find((r) => r.path === cur.parent) : null;
  }
  return out;
};

export default ROUTES;
