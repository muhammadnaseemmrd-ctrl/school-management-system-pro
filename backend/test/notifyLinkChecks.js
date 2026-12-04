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
const { resolve } = require('./lib/resolveLink');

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
};
