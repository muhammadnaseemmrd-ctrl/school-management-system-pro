// The tabs each dashboard really has, read out of the dashboard source at test time.
//
// A notification carries a link. If that link names a tab the dashboard does not have, the person
// is dropped on Home with no explanation and the notification is a dead end. So the test cannot be
// allowed to use a hand-written list that drifts: it reads the lists the dashboards themselves use.
const fs = require('fs');
const path = require('path');

const PAGES = path.join(__dirname, '..', '..', '..', 'frontend', 'src', 'pages');
const FILE = {
  admin: 'admin/Dashboard.jsx', teacher: 'teacher/Dashboard.jsx', student: 'student/Dashboard.jsx',
  parent: 'parent/Dashboard.jsx', agent: 'agent/Dashboard.jsx', director: 'director/Dashboard.jsx',
  superadmin: 'superadmin/Dashboard.jsx',
};

// Two shapes are used across the dashboards:
//   { id: 'exams', label: 'Exams', icon: ClipboardList }      (admin, teacher, agent, director, superadmin)
//   ['exams', 'Exams', ClipboardList]                          (student, parent)
// Both carry a label and an icon, which is what tells a tab entry apart from any other object or
// array in the file.
const OBJ = /\{\s*id:\s*'([a-zA-Z][a-zA-Z0-9-]*)'\s*,\s*label:\s*'[^']*'\s*,\s*icon:\s*[A-Za-z]/g;
const ARR = /\[\s*'([a-zA-Z][a-zA-Z0-9-]*)'\s*,\s*'[^']*'\s*,\s*[A-Z][A-Za-z0-9]*\s*\]/g;
// The director's dashboard writes its tabs inline with a label and no icon.
const OBJ_NO_ICON = /\{\s*id:\s*'([a-zA-Z][a-zA-Z0-9-]*)'\s*,\s*label:\s*'[^']*'\s*\}/g;
// The hashes a dashboard will accept used to be a list written out inside each dashboard file.
// Those lists are now one shared registry — frontend/src/app/dashboardTabs.js — which the
// dashboards and the notification resolver both read, so the two can no longer drift apart. Both
// shapes are still honoured: a dashboard that keeps its own list is read from the file.
const VALID = /validTabs\s*=\s*\[([^\]]*)\]/g;
const REGISTRY = path.join(__dirname, '..', '..', '..', 'frontend', 'src', 'app', 'dashboardTabs.js');
const registrySrc = fs.existsSync(REGISTRY) ? fs.readFileSync(REGISTRY, 'utf8') : '';
const registryTabs = (role) => {
  const m = registrySrc.match(new RegExp(`\\b${role}: \\[([^\\]]*)\\]`));
  return m ? new Set([...m[1].matchAll(/'([\w-]+)'/g)].map((x) => x[1])) : null;
};

const tabsFor = (role) => {
  const p = path.join(PAGES, FILE[role] || '');
  if (!FILE[role] || !fs.existsSync(p)) return null;
  const src = fs.readFileSync(p, 'utf8');
  const out = new Set();
  for (const m of src.matchAll(OBJ)) out.add(m[1]);
  for (const m of src.matchAll(ARR)) out.add(m[1]);
  for (const m of src.matchAll(OBJ_NO_ICON)) out.add(m[1]);
  for (const m of src.matchAll(VALID)) for (const q of m[1].matchAll(/'([a-zA-Z][a-zA-Z0-9-]*)'/g)) out.add(q[1]);
  for (const t of registryTabs(role) || []) out.add(t);
  return out;
};

// Two more views of the same file, because they answer different questions.
//
// RENDERS: the screens the dashboard can actually show, read from its own `activeTab === '...'`
// branches. A menu group never appears there, so this separates real screens from containers.
//
// BY_LINK: the hashes the dashboard will accept when one arrives in the URL, read from its
// hand-kept validTabs list. A screen in RENDERS but not in BY_LINK exists and cannot be linked to —
// which is what happened when five teacher tabs were added in later passes and the list was not.
const RENDERS = {};
const BY_LINK = {};
for (const role of Object.keys(FILE)) {
  const p = path.join(PAGES, FILE[role]);
  if (!fs.existsSync(p)) { RENDERS[role] = new Set(); BY_LINK[role] = null; continue; }
  const src = fs.readFileSync(p, 'utf8');
  RENDERS[role] = new Set([...src.matchAll(/(?:activeTab|activeSubTab|tab)\s*===\s*'([\w-]+)'/g)].map((m) => m[1]));
  const own = src.match(/validTabs\s*=\s*\[([^\]]*)\]/);
  const shared = /dashboardTabs/.test(src) ? registryTabs(role) : null;
  // A dashboard that never looks at location.hash cannot open any link, whatever tabs it has. That
  // was true of the group office until a notification about an acting session was found opening the
  // Schools page instead, so "no list" now means "reads the hash freely", not "accepts anything".
  // Reading the hash through the shared registry counts: tabFromHash() is where it is read now.
  const readsHash = /location\.hash/.test(src) || /tabFromHash|canonicalTab/.test(src);
  BY_LINK[role] = own ? new Set([...own[1].matchAll(/'([\w-]+)'/g)].map((x) => x[1]))
    : (shared || (readsHash ? null : new Set()));
}

const openableByLink = (role, tab) => {
  if (BY_LINK[role] === null) return (ALL[role] || new Set()).has(tab);   // reads the hash, no fixed list
  return BY_LINK[role].has(tab);
};

const ALL = {};
for (const role of Object.keys(FILE)) ALL[role] = tabsFor(role);

module.exports = { ALL, RENDERS, BY_LINK, openableByLink, tabsFor, roles: Object.keys(FILE) };
