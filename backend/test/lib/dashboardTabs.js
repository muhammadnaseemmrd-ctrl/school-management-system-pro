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
// Some dashboards also keep an explicit list of the hashes they will accept, which is the real
// authority for what a notification link may point at.
const VALID = /validTabs\s*=\s*\[([^\]]*)\]/g;

const tabsFor = (role) => {
  const p = path.join(PAGES, FILE[role] || '');
  if (!FILE[role] || !fs.existsSync(p)) return null;
  const src = fs.readFileSync(p, 'utf8');
  const out = new Set();
  for (const m of src.matchAll(OBJ)) out.add(m[1]);
  for (const m of src.matchAll(ARR)) out.add(m[1]);
  for (const m of src.matchAll(OBJ_NO_ICON)) out.add(m[1]);
  for (const m of src.matchAll(VALID)) for (const q of m[1].matchAll(/'([a-zA-Z][a-zA-Z0-9-]*)'/g)) out.add(q[1]);
  return out;
};

const ALL = {};
for (const role of Object.keys(FILE)) ALL[role] = tabsFor(role);

module.exports = { ALL, tabsFor, roles: Object.keys(FILE) };
