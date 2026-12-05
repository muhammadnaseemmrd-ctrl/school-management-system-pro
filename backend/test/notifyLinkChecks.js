// Every notification link must land on a page that exists.
//
// A notification is a promise: "something happened, press here to see it". When the link names a
// tab the dashboard does not have, the resolver hands back a hash nobody recognises and the person
// is dropped on Home with no explanation — the worst kind of bug, because nothing looks broken.
//
// This suite reads every link literal out of the backend, resolves it with the frontend's own
// resolver, and checks the result against the tab list the target dashboard itself uses. Nothing
// here is hand-written: the links come from the source, the tabs come from the source, and the
// resolver is the real one.
const fs = require('fs');
const path = require('path');
const { ALL, RENDERS, BY_LINK, openableByLink } = require('./lib/dashboardTabs');
const { resolve, canonicalise, routes, legacyToCanonical, mayOpen, screenFor, routeFor, trail } = require('./lib/resolveLink');
const { normalise } = require('../utils/notifyLink');

const ROOT = path.join(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', 'test', '.git']);
const SCHOOL_ROLES = ['admin', 'teacher', 'student', 'parent'];

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); }
    else if (e.name.endsWith('.js')) out.push(path.join(dir, e.name));
  }
  return out;
};

// link: '/x'            → one link, role taken from the path or from every role that can receive it
// link: `/${role}/...`  → one link per school role
// link: { parent: '/a', student: '/b' }  → one link per named role
const PLAIN = /link:\s*(['"`])([^'"`]*)\1/g;
// Who actually receives it. A hash-only link such as '#/brand' is fine for the role it is sent to
// and nonsense for every other, so the recipients expression decides which dashboards to check.
// Anything this cannot read is reported as unverified rather than failed: a guess in either
// direction would make the report worthless.
const HELPER_ROLES = [
  [/\bN?\.?\badmins\s*\(/, ['admin']],
  [/\bstudentAndParents\s*\(/, ['student', 'parent']],
  [/\b(parentsOf|parents)\s*\(/, ['parent']],
  [/\bteachers\s*\(/, ['teacher']],
  [/\bstudents\s*\(/, ['student']],
  // care and safety recipients are whoever holds a permission, which is a staff member either way
  [/\bholders\s*\(/, ['admin', 'teacher']],
  [/\bleadsFor|\bstaffFor\s*\(/, ['admin', 'teacher']],
];
const rolesFromRecipients = (expr) => {
  if (!expr) return null;
  const out = new Set();
  for (const [re, roles] of HELPER_ROLES) if (re.test(expr)) roles.forEach((r) => out.add(r));
  for (const m of expr.matchAll(/role:\s*'(\w+)'/g)) out.add(m[1]);
  // role: x === 'admin' ? 'admin' : 'teacher'  — both arms can receive it
  for (const m of expr.matchAll(/\?\s*'(\w+)'\s*:\s*'(\w+)'/g)) { out.add(m[1]); out.add(m[2]); }
  if (/roleOfModel|resolveRole/.test(expr)) SCHOOL_ROLES.forEach((r) => out.add(r));
  return out.size ? [...out] : null;
};
const OBJECT = /link:\s*\{([^}]*)\}/g;
const PAIR = /(\w+)\s*:\s*(['"`])([^'"`]*)\2/g;

const collect = () => {
  const found = [];
  for (const file of walk(ROOT)) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    const lines = src.split('\n');
    // The recipients of a call are usually on the same line as its link; where the call is spread
    // over several lines, look back and forward a little for the recipients expression.
    const recipientsNear = (i) => {
      // Prefer the recipients on the link's own line: most notify calls are written on one line,
      // and a window that reaches backwards can pick up the recipients of the previous call.
      const sameLine = lines[i].indexOf('recipients:');
      let expr = null;
      if (sameLine !== -1) expr = lines[i].slice(sameLine);
      else {
        const window = lines.slice(Math.max(0, i - 6), i + 7).join(' ');
        const at = window.indexOf('recipients:');
        if (at === -1) return null;
        const tail = window.slice(at, at + 400);
        const end = tail.indexOf('});');
        expr = tail.slice(0, end === -1 ? 240 : end);
      }
      // recipients is often a variable built a line or two earlier (recipients: tell). Follow it to
      // its definition rather than giving up, otherwise most of the care module goes unchecked.
      const bare = expr.match(/recipients:\s*([A-Za-z_$][\w$]*)\s*[,}]/);
      if (bare && !/^(await|null|undefined)$/.test(bare[1])) {
        const def = new RegExp(`(?:const|let|var)\\s+${bare[1]}\\s*=([^;]*);`).exec(src)
          || new RegExp(`(?:const|let|var)\\s*\\{[^}]*\\b${bare[1]}\\b[^}]*\\}\\s*=([^;]*);`).exec(src);
        if (def) return `${expr} ${def[1]}`;
      }
      return expr;
    };
    lines.forEach((line, i) => {
      for (const m of line.matchAll(OBJECT)) {
        for (const p of m[1].matchAll(PAIR)) {
          if (p[1] === 'default') continue;
          found.push({ file: rel, line: i + 1, link: p[3], roles: [p[1]] });   // the key names the role
        }
      }
      for (const m of line.matchAll(PLAIN)) {
        const link = m[2];
        if (!link || /^https?:\/\//.test(link)) continue;    // an outside address is refused by the resolver on purpose
        const named = link.match(/^\/(admin|teacher|student|parent|agent|director|superadmin)\b/);
        if (named) { found.push({ file: rel, line: i + 1, link, roles: [named[1]] }); continue; }
        const roles = rolesFromRecipients(recipientsNear(i));
        if (link.includes('${')) {
          // the role is filled in at run time, so it has to work for every role it can reach
          found.push({ file: rel, line: i + 1, link, roles: roles || SCHOOL_ROLES, interpolated: true });
        } else if (roles) found.push({ file: rel, line: i + 1, link, roles });
        else found.push({ file: rel, line: i + 1, link, roles: [], unverified: true });
      }
    });
  }
  return found;
};

module.exports = async ({ log }) => {
  const found = collect();
  log(found.length > 25, `the backend writes ${found.length} notification links, read out of the source`);

  const bad = [];     // the link names a tab that does not exist: the person lands on Home
  const weak = [];    // the link works but names no tab, so it opens the dashboard's default page
  for (const f of found) {
    for (const role of f.roles) {
      const tabs = ALL[role];
      if (!tabs) continue;                                    // no dashboard of that kind to check against
      // a role-interpolated link is resolved as that role would receive it
      const link = f.interpolated ? f.link.replace(/\$\{[^}]*\}/, role) : f.link;
      const target = resolve(link, role);
      if (!target) { bad.push({ ...f, role, why: 'the resolver refuses it' }); continue; }
      const tab = (target.hash || '').replace(/^#\/?/, '');
      const onOwnDashboard = target.path === `/${role}/dashboard`;
      if (!onOwnDashboard) {
        // a path that is not a dashboard still has to be a real route, and /role/anything renders
        // the dashboard on its default tab, which is not where the notification said it would go
        if (/^\/(admin|teacher|student|parent|agent|director|superadmin)\//.test(target.path)) {
          bad.push({ ...f, role, why: `opens ${target.path}, which renders the dashboard on its default tab` });
        }
        continue;
      }
      if (!tab) { weak.push({ ...f, role }); continue; }
      if (!tabs.has(tab)) { bad.push({ ...f, role, why: `the ${role} dashboard has no "${tab}" tab` }); continue; }
      // The tab exists, but the dashboard also has to accept it when it arrives in the URL.
      if (!openableByLink(role, tab)) bad.push({ ...f, role, why: `the ${role} dashboard has a "${tab}" tab but will not open it from a link` });
    }
  }

  // Deliberately reported one per line: each is a separate dead end a person can hit.
  for (const b of bad) log(false, `${b.file}:${b.line} link "${b.link}" for a ${b.role}: ${b.why}`);
  const checked = found.filter((f) => f.roles.length).length;
  const unverified = found.filter((f) => f.unverified);
  log(bad.length === 0, `every notification link lands on a page that exists (${checked} of ${found.length} links checked across ${new Set(found.map((f) => f.file)).size} files)`);
  for (const w of weak) log(true, `note: ${w.file}:${w.line} "${w.link}" opens the ${w.role} dashboard's default tab rather than a named one`);
  for (const u of unverified) log(true, `note: ${u.file}:${u.line} "${u.link}" — could not read who receives it, so it is left to the journey tests`);
  log(unverified.length <= 5, `${unverified.length} links could not have their recipients read statically`);

  // The aliases exist to paper over per-role tab names; one that points nowhere is worse than none.
  const aliasSrc = fs.readFileSync(path.join(ROOT, '..', 'frontend', 'src', 'utils', 'notificationLink.js'), 'utf8');
  const aliasBlock = aliasSrc.slice(aliasSrc.indexOf('TAB_ALIASES'), aliasSrc.indexOf('export'));
  let aliasBad = 0;
  for (const m of aliasBlock.matchAll(/(\w+):\s*\{([^}]*)\}/g)) {
    const role = m[1];
    if (!ALL[role]) continue;
    for (const p of m[2].matchAll(/'?([a-zA-Z][\w-]*)'?\s*:\s*'([^']+)'/g)) {
      if (!ALL[role].has(p[2])) { aliasBad++; log(false, `the ${role} alias ${p[1]} -> ${p[2]} points at a tab that does not exist`); }
    }
  }
  log(aliasBad === 0, 'every per-role tab alias points at a tab that exists');

  // The guard that stops this drifting again. Each dashboard keeps a hand-written list of the
  // hashes it will accept; tabs added later were not added to it, so screens existed that no
  // notification could reach. Anything the dashboard can render has to be reachable by link.
  for (const role of Object.keys(RENDERS)) {
    if (BY_LINK[role] === null) continue;               // this dashboard reads the hash with no fixed list
    const orphans = [...RENDERS[role]].filter((t) => !BY_LINK[role].has(t));
    log(orphans.length === 0, `every screen the ${role} dashboard can show is also reachable by link${orphans.length ? ` — missing from its list: ${orphans.join(', ')}` : ` (${RENDERS[role].size} screens)`}`);
  }

  /* ─────────────── M01: the canonical route tree and its aliases ─────────────── */
  log(true, '--- the canonical tree: every screen has an address, and every old link still opens ---');

  log(routes.length >= 15, `the registry declares ${routes.length} canonical routes`);

  // INT-001: one registry, and nothing in it is malformed.
  const malformed = routes.filter((r) => !/^\/app(\/|$)/.test(r.path) || !Array.isArray(r.roles) || !r.roles.length || !r.title);
  log(malformed.length === 0, `every route starts at /app, names who may open it and has a title${malformed.length ? ` — ${malformed.map((m) => m.path).join(', ')}` : ''}`);

  const dupes = routes.map((r) => r.path).filter((p, i, a) => a.indexOf(p) !== i);
  log(dupes.length === 0, `no address is declared twice${dupes.length ? ` — ${dupes.join(', ')}` : ''}`);

  // INT-003: the fourteen legacy keys the crosswalk verified must each have an alias that resolves.
  const CROSSWALK = [
    ['teacher', 'assessments'], ['teacher', 'termPapers'], ['teacher', 'omr'], ['teacher', 'homework'],
    ['teacher', 'bookShelf'], ['teacher', 'pendingChanges'], ['student', 'quizzes'], ['parent', 'quizzes'],
    ['parent', 'timetable'], ['parent', 'fees'], ['admin', 'omr'], ['admin', 'feesCenter'],
    ['admin', 'studio'], ['director', 'sessions'],
  ];
  let aliased = 0;
  for (const [role, tab] of CROSSWALK) {
    const target = legacyToCanonical[`${role}#${tab}`];
    if (!target) { log(false, `the legacy screen ${role}#${tab} has no canonical address, so the crosswalk cannot be honoured`); continue; }
    aliased++;
    // and the canonical address must be openable by the role that used to reach the old one
    const concrete = target.split('?')[0].replace(/:\w+/g, 'x');
    log(mayOpen(concrete, role), `  ${role}#${tab} -> ${target}, and a ${role} may open it`);
  }
  log(aliased === CROSSWALK.length, `all ${CROSSWALK.length} legacy screens from the crosswalk have a canonical address`);

  // INT-013: a route refuses a role that has no business on it.
  const refusals = [['/app/finance', 'student'], ['/app/finance', 'parent'], ['/app/acting/sessions', 'teacher'],
                    ['/app/approvals/pending', 'student'], ['/app/children/x/fees', 'teacher']];
  let shut = 0;
  for (const [p, role] of refusals) { if (!mayOpen(p, role)) shut++; else log(false, `a ${role} can open ${p}`); }
  log(shut === refusals.length, `${shut} of ${refusals.length} canonical routes refuse the wrong role`);

  // INT-014: a stored link still opens, and can also be offered at its new address.
  const stored = [
    ['/admin/dashboard#/feesCenter', 'admin', '/app/finance'],
    ['/teacher/dashboard#/pendingChanges', 'teacher', '/app/approvals/pending'],
    ['/director/dashboard#/sessions', 'director', '/app/acting/sessions'],
    ['/admin/dashboard#/studio', 'admin', '/app/studio/templates'],
  ];
  for (const [link, role, want] of stored) {
    const old = resolve(link, role);
    log(!!old && old.path === `/${role}/dashboard`, `the stored link ${link} still opens the dashboard it always did`);
    const neu = canonicalise(link, role);
    log(!!neu && neu.path === want, `  and the same notification can be offered at ${want}${neu ? '' : ' — it cannot'}`);
  }

  // A route that names a record cannot be built without that record's id.
  log(canonicalise('/parent/dashboard#/fees', 'parent') === null,
    'a route that names a child is not built without the child, rather than built with a hole in it');
  const withChild = canonicalise('/parent/dashboard#/fees', 'parent', { studentId: 'abc123' });
  log(!!withChild && withChild.path === '/app/children/abc123/fees', 'and with the child it names them in the address (INT-005)');

  // INT-008: every route can say what it is inside of.
  const deep = trail('/app/children/:studentId/fees');
  log(deep.length >= 2 && deep[0].path === '/app/children', `a deep address knows its trail: ${deep.map((t) => t.title).join(' > ')}`);
  const orphans = routes.filter((r) => r.parent && !routes.some((x) => x.path === r.parent));
  log(orphans.length === 0, `no route points at a parent that does not exist${orphans.length ? ` — ${orphans.map((o) => o.path).join(', ')}` : ''}`);

  // Every screen a canonical route claims to render must be a screen that dashboard really has.
  let wrongScreen = 0;
  for (const r of routes) {
    for (const [role, tab] of Object.entries(r.screen || {})) {
      if (!ALL[role] || !ALL[role].has(tab)) { wrongScreen++; log(false, `${r.path} says it shows the ${role} screen "${tab}", which does not exist`); }
    }
    for (const byRole of Object.values(r.types || {})) {
      for (const [role, tab] of Object.entries(byRole)) {
        if (!ALL[role] || !ALL[role].has(tab)) { wrongScreen++; log(false, `${r.path} says it shows the ${role} screen "${tab}", which does not exist`); }
      }
    }
  }
  log(wrongScreen === 0, 'every screen a canonical route renders is a screen that dashboard actually has');

  // And it must be openable by link, or the address leads to the dashboard's default page.
  let unopenable = 0;
  for (const r of routes) {
    for (const [role, tab] of Object.entries(r.screen || {})) {
      if (ALL[role] && ALL[role].has(tab) && !openableByLink(role, tab)) {
        unopenable++; log(false, `${r.path} renders ${role}#${tab}, which that dashboard will not open from a link`);
      }
    }
  }
  log(unopenable === 0, 'and every one of them can be opened from a link');

  /* ───────── pressing the notification has to move the screen, not just name a real address ─────────
   *
   * Everything above checks that the address a notification carries is a real one. That is not the
   * same as the notification working, and the difference was a live bug: the fee-screenshot
   * notification named '/admin/dashboard#/feesCenter', which is correct and passes every check
   * above, and pressing it did nothing. Three reasons, none of them about the address:
   *
   *   1. The dashboards read location.hash once, when they mounted. A notification pointing at the
   *      page you are already on is a same-document change, so nothing remounted and nothing read
   *      the new hash.
   *   2. The bell worked around that by assigning location.href and then calling location.reload().
   *      Those race: the reload could fire against the address as it stood before the hash was
   *      applied, putting the person back on the tab they started from.
   *   3. The back-button trap rewrote the URL to `#/${activeTab}` on every popstate, reading the
   *      tab from the closure it was built with — so it could pin the old tab back.
   *
   * So the checks below are about behaviour, not addresses.
   */
  log(true, '--- and pressing it moves the screen ---');

  const FRONT = path.join(ROOT, '..', 'frontend', 'src');
  const front = (p) => fs.readFileSync(path.join(FRONT, p), 'utf8');

  for (const role of ['admin', 'teacher', 'student', 'parent']) {
    const src = front(`pages/${role}/Dashboard.jsx`);
    log(/addEventListener\('hashchange'/.test(src),
      `the ${role} dashboard follows a hash change while it is open, so a link to its own page lands`);
  }

  // Comments stripped: the bell explains the old race in a comment, which is not the same as doing it.
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const bell = code(front('components/NotificationBell.jsx'));
  log(!/location\.reload\(\)/.test(bell), 'the bell does not race a reload against the address it has just set');
  log(/addEventListener|dispatchEvent\(new Event\('hashchange'\)\)/.test(bell) || /location\.hash = /.test(bell),
    'and it changes the hash, which the dashboards now listen for');

  for (const role of ['admin', 'teacher', 'student']) {
    const src = front(`pages/${role}/Dashboard.jsx`);
    const trap = src.slice(src.indexOf('handlePopState'), src.indexOf('handlePopState') + 700);
    log(/getTabFromHash\(\)/.test(trap),
      `the ${role} back-button trap holds the tab the address names, not the one its closure was built with`);
  }

  // One registry, read by the dashboards and by the resolver. Two copies is how the drift started.
  log(fs.existsSync(path.join(FRONT, 'app', 'dashboardTabs.js')), 'the tab lists and aliases live in one shared registry');
  for (const role of ['admin', 'teacher', 'student']) {
    log(!/const validTabs = \[/.test(front(`pages/${role}/Dashboard.jsx`)),
      `the ${role} dashboard no longer keeps its own copy of the tab list`);
  }

  /* ───────── the shape a phone push can follow ─────────
   *
   * A Web Push notification has no resolver in front of it: the service worker calls
   * client.navigate(url) on whatever was stored. So '#/care' resolved against the site root and
   * dropped the person on the landing page. utils/notifyLink settles the shape per recipient.
   */
  log(true, '--- the stored shape works for a phone push too ---');
  const shapes = [
    ['#/care', 'teacher', '/teacher/dashboard#/care'],
    ['#/wellbeing', 'parent', '/parent/dashboard#/wellbeing'],
    ['#/brand', 'admin', '/admin/dashboard#/brand'],
    ['#/inclusion', 'teacher', '/teacher/dashboard#/inclusion'],
    ['/teacher#/registrar', 'teacher', '/teacher/dashboard#/registrar'],
    ['/admin?tab=syncDesk', 'admin', '/admin/dashboard#/syncDesk'],
    ['/admin/dashboard#/feesCenter', 'admin', '/admin/dashboard#/feesCenter'],
    ['/parent/dashboard', 'parent', '/parent/dashboard'],
    ['/app/library', 'teacher', '/app/library'],
    ['/service/abcdef', 'parent', '/service/abcdef'],
    ['/driver', 'admin', '/driver'],
    ['https://elsewhere.test/x', 'admin', 'https://elsewhere.test/x'],
  ];
  for (const [link, role, want] of shapes) {
    const got = normalise(link, role);
    log(got === want, `"${link}" stored for a ${role} is "${got}"${got === want ? '' : `, expected "${want}"`}`);
  }
  let bareLeft = 0;
  for (const f of found) for (const role of f.roles) {
    if (!SCHOOL_ROLES.includes(role) || f.interpolated) continue;
    if (normalise(f.link, role).startsWith('#')) { bareLeft++; log(false, `${f.file}:${f.line} "${f.link}" is still a bare hash for a ${role}, which a push resolves to the landing page`); }
  }
  log(bareLeft === 0, 'no stored link is left as a bare hash for a push to resolve against the site root');

  /* ───────── a link naming someone else's dashboard is redirected, not followed ─────────
   *
   * One notification often goes to several roles off one link — a leave decision reaches the family
   * and the staff member who asked for it. Sending a teacher to /admin/dashboard is a dead end.
   */
  log(true, '--- a link for another role is redirected to the reader\'s own screen ---');
  const redirects = [
    ['/admin/dashboard#/attendance-ops', 'teacher', '/teacher/dashboard', '#/attendanceDesk'],
    ['/admin/dashboard#/finance', 'parent', '/parent/dashboard', '#/home'],
    ['/admin/dashboard#/feesCenter', 'admin', '/admin/dashboard', '#/feesCenter'],
    ['/parent/dashboard#/fees', 'student', '/student/dashboard', '#/fees'],
  ];
  for (const [link, role, wantPath, wantHash] of redirects) {
    const r = resolve(normalise(link, role), role);
    const ok = r && r.path === wantPath && r.hash === wantHash;
    log(ok, `a ${role} reading "${link}" lands on ${wantPath}${wantHash}${ok ? '' : ` — got ${r ? r.path + r.hash : 'nothing'}`}`);
  }
  let crossed = 0;
  for (const f of found) for (const role of f.roles) {
    if (!SCHOOL_ROLES.includes(role) || f.interpolated) continue;
    const r = resolve(normalise(f.link, role), role);
    if (!r) continue;
    const other = SCHOOL_ROLES.find((d) => d !== role && r.path.startsWith(`/${d}/`));
    if (other) { crossed++; log(false, `${f.file}:${f.line} "${f.link}" sends a ${role} to the ${other} dashboard`); }
  }
  log(crossed === 0, 'no notification sends anyone into a dashboard that is not theirs');

  // And the same has to hold for the link as it is STORED, not only as the bell resolves it. A
  // phone push has no resolver in front of it, so a stored '/admin/dashboard#/...' handed to a
  // teacher bounces them to their own default tab — the notification named a screen and opened a
  // different one. That was real for five attendance notifications sent to the office and the
  // class teacher at once; they now carry a screen for each.
  let storedCross = 0;
  for (const f of found) for (const role of f.roles) {
    if (!SCHOOL_ROLES.includes(role) || f.interpolated) continue;
    const stored = normalise(f.link, role);
    const other = SCHOOL_ROLES.find((d) => d !== role && stored.startsWith(`/${d}/`));
    if (other) { storedCross++; log(false, `${f.file}:${f.line} stores "${stored}" for a ${role}, which a push would open on the ${other} dashboard`); }
  }
  log(storedCross === 0, 'and no stored link would open the wrong dashboard when a phone push follows it');
};
