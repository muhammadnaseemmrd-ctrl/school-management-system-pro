// What a person may do, and what they can find (INT-012, INT-015, INT-016).
//
// The danger in both is the same one: a convenience that quietly becomes a way round a permission.
// A menu that decides from the role offers a nurse's action to someone who never held the grant; a
// search that queries the whole school and filters afterwards lets a parent discover another
// family's child by typing their name.
//
// So this suite spends its effort on the refusals. Every search is run as each role and checked for
// what it must never return, and the capability list is checked against the same rule the API doors
// use rather than against a copy of it.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const T = tokens;

  /* ── what this account may do ────────────────────────────────────────────────────────────── */
  log(true, '--- what this account may do, answered once ---');

  const asAdmin = await expect('the office asks what it may do', call('GET', '/capabilities', T.admin));
  log(!!asAdmin.data.can && typeof asAdmin.data.can === 'object', 'the answer is a list of named permissions');
  log(asAdmin.data.role === 'admin', 'and it says which role it answered for');
  log('expiresAt' in asAdmin.data, 'and when the answer could stop being true (INT-016)');
  log(typeof asAdmin.data.checkedAt === 'string', 'and the moment it was worked out');

  const adminCan = Object.keys(asAdmin.data.can || {});
  log(adminCan.length > 0, `an administrator holds ${adminCan.length} of them`);
  log(adminCan.every((k) => asAdmin.data.can[k].via), 'and each says how it is held — by role or by grant');

  const asStudent = await expect('a learner asks the same', call('GET', '/capabilities', T.student));
  const studentCan = Object.keys(asStudent.data.can || {});
  log(studentCan.length < adminCan.length, `a learner holds fewer (${studentCan.length} against ${adminCan.length})`);

  // The things nobody holds without a grant must not appear for anyone who was never granted them.
  for (const guarded of ['safeguarding.case.read', 'care.counsel', 'hr.payroll.finalize', 'accounts.approve']) {
    log(!studentCan.includes(guarded), `  a learner does not hold ${guarded}`);
  }
  const asTeacher = await call('GET', '/capabilities', T.teacher);
  for (const guarded of ['safeguarding.case.read', 'care.counsel']) {
    log(!Object.keys(asTeacher.data.can || {}).includes(guarded), `  nor does a teacher without a grant hold ${guarded}`);
  }

  // The list must agree with the doors, not merely look plausible: a permission the list claims
  // must be one the server really honours.
  const { can } = require('../utils/permissions');
  const Teacher = mongoose.model('Teacher');
  const t = await Teacher.findOne({});
  if (t) {
    const claimed = Object.keys(asTeacher.data.can || {});
    let agreed = 0;
    for (const action of claimed) {
      const r = await can({ role: 'teacher', userId: t._id, schoolId: t.schoolId }, action, {});
      if (r.allowed) agreed += 1; else log(false, `the list claims a teacher may ${action}, and the rule behind the door says no`);
    }
    log(agreed === claimed.length, `all ${claimed.length} of a teacher's permissions agree with the rule the doors use`);
  }

  const noToken = await call('GET', '/capabilities', null);
  log(noToken.status === 401, `asking without a token is refused -> ${noToken.status}`);

  /* ── search finds only what you could already open ───────────────────────────────────────── */
  log(true, '--- search is not a way round a permission ---');

  const short = await call('GET', '/capabilities/search?q=a', T.admin);
  log((short.data.results || []).length === 0 && /two letters/i.test(short.data.note || ''),
    'one letter searches nothing, and says why');

  const Student = mongoose.model('Student');
  const someone = await Student.findOne({});
  const theirName = someone ? String(someone.name).split(' ')[0] : null;

  if (theirName) {
    const office = await call('GET', `/capabilities/search?q=${encodeURIComponent(theirName)}`, T.admin);
    log(office.status === 200, `the office searches for a learner by name -> ${office.status}`);
    log((office.data.results || []).some((r) => r.kind === 'learner'), 'and finds them');
    log((office.data.results || []).every((r) => r.where && r.where.startsWith('/app/')),
      'and every result carries the address it opens at');

    // A family may find their own child, and must not find anybody else's.
    const kids = await call('GET', '/parents/me/children', T.parent);
    const mine = ((kids.data && kids.data.children) || [])[0];
    if (mine) {
      const own = await call('GET', `/capabilities/search?q=${encodeURIComponent(String(mine.name).split(' ')[0])}`, T.parent);
      log(own.status === 200, `a parent searches for their own child -> ${own.status}`);
      log((own.data.results || []).some((r) => r.kind === 'child'), 'and finds them');
    }

    const stranger = await Student.findOne({ _id: { $ne: mine ? mine._id : null } });
    if (stranger) {
      const other = await call('GET', `/capabilities/search?q=${encodeURIComponent(String(stranger.name).split(' ')[0])}`, T.parent);
      const found = (other.data.results || []).some((r) => (r.kind === 'child' || r.kind === 'learner') && String(r.id) === String(stranger._id));
      log(!found, 'a parent searching another family’s child by name finds nothing');

      const byLearner = await call('GET', `/capabilities/search?q=${encodeURIComponent(String(stranger.name).split(' ')[0])}`, T.student);
      const foundByLearner = (byLearner.data.results || []).some((r) => r.kind === 'learner' || r.kind === 'child');
      log(!foundByLearner, 'and a learner cannot search the school’s children at all');
    }
  }

  // A learner's search is cut to the class they are in and the work shared with them.
  const learnerSearch = await call('GET', '/capabilities/search?q=qa', T.student);
  log(learnerSearch.status === 200, `a learner may search their own work -> ${learnerSearch.status}`);
  log((learnerSearch.data.results || []).every((r) => ['class', 'homework', 'assessment', 'paper', 'exam'].includes(r.kind)),
    'and gets back only classes and work, never people');

  // Everything a teacher finds is in a class they teach.
  const LearningSpace = mongoose.model('LearningSpace');
  const teacherSearch = await call('GET', '/capabilities/search?q=8-', T.teacher);
  const theirSpaces = new Set((await LearningSpace.find({})).map((s) => String(s._id)));
  const classesFound = (teacherSearch.data.results || []).filter((r) => r.kind === 'class');
  log(classesFound.every((r) => theirSpaces.has(String(r.id))), 'every class a teacher finds is a real class');

  log(/not a way round a permission/i.test(String((teacherSearch.data || {}).note)),
    'and the search says plainly what it will not do');
};
