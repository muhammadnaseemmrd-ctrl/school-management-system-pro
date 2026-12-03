// The rules that hold while a director is using somebody else's account.
//
// Two of them, and they are the whole feature:
//
//   1. Some things stay shut. A director acting as a teacher is still not that child's teacher, so care logs,
//      health records, safeguarding entries and counselling notes do not open — not even to look at. A child tells
//      their teacher something in confidence; a group office signing in later is not who they told.
//   2. Nothing they change happens yet. A write is kept exactly as it arrived and replayed only when the account's
//      owner approves it. So the school's records never move until the person responsible for them says so.
//
// Both rules are enforced here rather than in each screen, because a rule that lives in one place is a rule, and a
// rule repeated in two hundred places is a hope.

// Shut while acting, however the request is dressed up. Matched against the path with /api removed.
const CLOSED = [
  { re: /^\/care(\/|$)/, what: 'student care records' },
  { re: /^\/early\/(care|safety|diary)(\/|$)/, what: 'the nursery care log and child safety profiles' },
  { re: /^\/security\/evidence(\/|$)/, what: 'incident evidence' },
  { re: /^\/complaints(\/|$)/, what: 'complaints' },
  { re: /^\/students\/[^/]+\/(health|medical|care|safeguarding)(\/|$)/, what: 'a child’s health and safeguarding records' },
  { re: /^\/hr\/(staff|contracts)\/[^/]+\/(documents|medical)(\/|$)/, what: 'staff personal files' },
  { re: /^\/analytics\/(pulse|wellbeing)(\/|$)/, what: 'the staff wellbeing pulse' },
];

// Allowed through untouched, because without them the session cannot be driven at all.
const PASSTHROUGH = [
  /^\/acting(\/|$)/,              // stopping, and the tray itself
  /^\/auth\/(profile|logout|accounts)(\/|$)/,
  /^\/notifications(\/|$)/,
  /^\/upload(\/|$)/,              // a file has to reach the server before the change that refers to it can be judged
];

// Never held for approval, never allowed either: these would hand the school away rather than change a record in it.
const FORBIDDEN = [
  { re: /^\/auth\/change-password(\/|$)/, what: 'change somebody’s password' },
  { re: /^\/permissions(\/|$)/, what: 'change who may do what' },
  { re: /^\/schools\/[^/]+\/(delete|close)(\/|$)/, what: 'close the school' },
  { re: /^\/backup(\/|$)/, what: 'take or restore a backup' },
  { re: /^\/director(\/|$)/, what: 'act on the group office from inside a school account' },
];

const pathOf = (req) => String(req.originalUrl || req.url || '').split('?')[0].replace(/^\/api(?=\/)/, '') || '/';
const READ = new Set(['GET', 'HEAD', 'OPTIONS']);

const closedFor = (path) => CLOSED.find((c) => c.re.test(path)) || null;
const passthrough = (path) => PASSTHROUGH.some((re) => re.test(path));
const forbidden = (path) => FORBIDDEN.find((f) => f.re.test(path)) || null;

/* ───────────────────────── saying what a change would do ───────────────────────── */

// A person approving a change needs a sentence, not a method and a path. These are deliberately plain: better a
// slightly vague "Change something in fees" than a confident sentence that is wrong.
const AREAS = [
  [/^\/students(\/|$)/, 'Students', 'a student'],
  [/^\/teachers(\/|$)/, 'Teachers', 'a teacher'],
  [/^\/classes(\/|$)/, 'Classes', 'a class'],
  [/^\/subjects(\/|$)/, 'Subjects', 'a subject'],
  [/^\/fees(\/|$)/, 'Fees', 'a fee record'],
  [/^\/finance(\/|$)/, 'Accounts', 'the books'],
  [/^\/hr(\/|$)/, 'Staff and payroll', 'a staff record'],
  [/^\/attendance/, 'Attendance', 'the register'],
  [/^\/daily-attendance/, 'Attendance', 'the register'],
  [/^\/marks(\/|$)/, 'Marks', 'marks'],
  [/^\/assess(\/|$)/, 'Exams and quizzes', 'an assessment'],
  [/^\/curriculum\/papers/, 'Term papers', 'a term paper'],
  [/^\/curriculum\/books/, 'Books and chapters', 'a book'],
  [/^\/curriculum(\/|$)/, 'Curriculum', 'the curriculum'],
  [/^\/timetable/, 'Timetable', 'the timetable'],
  [/^\/homework(\/|$)/, 'Homework', 'homework'],
  [/^\/admissions(\/|$)/, 'Admissions', 'an application'],
  [/^\/messages(\/|$)|^\/comms(\/|$)/, 'Messages', 'a message'],
  [/^\/notices(\/|$)/, 'Notices', 'a notice'],
  [/^\/events(\/|$)/, 'Events', 'an event'],
  [/^\/library(\/|$)/, 'Library', 'a library record'],
  [/^\/store(\/|$)/, 'School store', 'a store record'],
  [/^\/transport(\/|$)/, 'Transport', 'a transport record'],
  [/^\/procure(\/|$)/, 'Purchasing', 'a purchase record'],
  [/^\/studio(\/|$)/, 'Documents', 'a document'],
  [/^\/schools(\/|$)/, 'School setup', 'the school settings'],
  [/^\/campuses(\/|$)/, 'Branches', 'a branch'],
  [/^\/training(\/|$)/, 'Training', 'a course'],
  [/^\/registrar(\/|$)/, 'Registrar', 'a registrar record'],
  [/^\/safety(\/|$)/, 'Safety desk', 'a safety record'],
  [/^\/security(\/|$)/, 'Security devices', 'a device record'],
  [/^\/theme(\/|$)|^\/brand/, 'Brand and theme', 'the look of the school'],
  [/^\/dataio(\/|$)/, 'Importing', 'imported records'],
];

const VERB = { POST: 'Add', PUT: 'Change', PATCH: 'Change', DELETE: 'Remove' };

// A name in the body makes the sentence far more useful: "Add a student — Ayesha Khan".
const NAMED = ['name', 'title', 'fullName', 'studentName', 'subject', 'label', 'series'];
const nameIn = (body) => {
  if (!body || typeof body !== 'object') return '';
  for (const k of NAMED) {
    const v = body[k];
    if (typeof v === 'string' && v.trim().length > 1 && v.trim().length < 80) return v.trim();
  }
  return '';
};

const describe = (method, path, body) => {
  const hit = AREAS.find(([re]) => re.test(path));
  const area = hit ? hit[1] : 'Other';
  const thing = hit ? hit[2] : 'something';
  const verb = VERB[method] || 'Change';
  // A trailing word after a record's id tells you more than the verb does: /papers/:id/approve -> "Approve".
  // It only counts when it really does follow an id, or "/curriculum/books" would read as "Books a book".
  const parts = path.split('/').filter(Boolean);
  const tail = parts[parts.length - 1] || '';
  const before = parts[parts.length - 2] || '';
  const isId = (x) => /^[0-9a-f]{24}$/i.test(x) || /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(x);
  const action = method === 'POST' && isId(before) && /^[a-z][a-z-]{2,24}$/.test(tail) ? tail.replace(/-/g, ' ') : '';
  const named = nameIn(body);
  const head = action ? `${action[0].toUpperCase()}${action.slice(1)} ${thing}` : `${verb} ${thing}`;
  return { area, summary: named ? `${head} — ${named}` : head };
};

/* ───────────────────────── the decision ───────────────────────── */

// Returns what should happen to this request: 'pass', 'blocked' or 'hold'.
const classify = (req) => {
  const path = pathOf(req);
  if (passthrough(path)) return { action: 'pass', path };
  const shut = closedFor(path);
  if (shut) return { action: 'blocked', path, what: shut.what };
  if (READ.has(req.method)) return { action: 'pass', path };
  const no = forbidden(path);
  if (no) return { action: 'refused', path, what: no.what };
  return { action: 'hold', path, ...describe(req.method, path, req.body) };
};

module.exports = { classify, pathOf, describe, CLOSED, FORBIDDEN, PASSTHROUGH };
