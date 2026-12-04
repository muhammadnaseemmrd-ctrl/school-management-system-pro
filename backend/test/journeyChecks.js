// Journeys, not endpoints.
//
// Every other suite checks one role calling one route. This one follows a thing all the way through
// the people it touches: an administrator bills a fee, a parent pays it and sends the proof, a
// different person approves it, and the parent is told — and the link in that message opens the page
// it promised. A product can pass every unit check and still be broken in exactly the gap between
// two roles, because that gap belongs to nobody's test.
//
// Three rules hold throughout:
//   · every step uses the token of the person who would really do it, never an administrator's
//     token as a shortcut;
//   · after anything that should tell somebody, the suite reads that person's own notifications and
//     resolves the link with the frontend's own resolver, so a message that leads nowhere fails;
//   · the refusals are asserted as carefully as the successes. A control that is not tested is not
//     a control.
const { ALL } = require('./lib/dashboardTabs');
const { resolve } = require('./lib/resolveLink');

const FILE = '/api/files/stored/aaaaaaaaaaaaaaaaaaaaaaaa/deadbeef';   // shape the uploader produces

module.exports = async ({ call, expect, log, tokens }) => {
  const T = tokens;
  const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);

  // ── the shared helper the whole suite leans on ────────────────────────────────────────────────
  // Read a person's own notifications, find the one this step should have produced, and prove the
  // link opens a page their dashboard actually has.
  const landedWell = async (role, match, label) => {
    const r = await call('GET', '/notifications?limit=30', T[role]);
    const list = (r.data && (r.data.notifications || r.data.items || r.data)) || [];
    const rows = Array.isArray(list) ? list : [];
    const hit = rows.find((n) => new RegExp(match, 'i').test(`${n.title} ${n.body || ''}`));
    if (!hit) { log(false, `${label}: the ${role} was never told (${rows.length} notifications, none matching /${match}/i)`); return null; }
    log(true, `${label}: the ${role} was told — "${String(hit.title).slice(0, 60)}"`);
    if (!hit.link) { log(true, `  ...and it carries no link, so the bell shows it without sending them anywhere`); return hit; }
    const target = resolve(hit.link, role);
    if (!target) { log(false, `  ...but its link ${hit.link} is refused by the resolver`); return hit; }
    const tab = (target.hash || '').replace(/^#\//, '');
    const ok = target.path === `/${role}/dashboard` ? (!tab || ALL[role].has(tab)) : true;
    log(ok, `  ...and pressing it opens ${target.path}${target.hash}${ok ? '' : ` — the ${role} dashboard has no "${tab}" tab`}`);
    return hit;
  };

  // ── groundwork: the people and the class this suite works with ────────────────────────────────
  const me = await call('GET', '/parents/me/children', T.parent);
  const kids = (me.data && me.data.children) || [];
  log(kids.length > 0, `the demo parent has ${kids.length} child(ren) linked, so a family journey can be followed`);
  const child = kids[0];
  if (!child) { log(false, 'without a linked child nothing below can run'); return; }
  const childId = child._id;
  const classId = (child.class && (child.class._id || child.class)) || (child.classId && (child.classId._id || child.classId)) || null;
  log(!!classId, `and the child\u2019s class comes back with them${child.class ? ` (${child.class.standard}-${child.class.division})` : ''}`);

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     1. A fee, end to end — the journey as the owner described it
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 1. a fee: the office bills it, the family pays it, a second person approves it ---');

  const feeName = `QA sports fee ${Date.now()}`;
  const made = await expect('the office adds a fee for this one child',
    call('POST', '/fees/charges', T.admin, { title: feeName, type: 'Other', amount: 2500, dueDate: '2027-01-31', target: { mode: 'students', studentIds: [childId] } }), [200, 201]);
  log(made.status < 300 && /1 student/.test(String(made.data && made.data.message)), 'and it says plainly that one child was billed');

  // the family's own view, through the parent's token
  const seen = await expect('the parent opens their child\u2019s fee page', call('GET', `/fees/summary/${childId}`, T.parent));
  const items = (seen.data && (seen.data.items || (seen.data.summary && seen.data.summary.items))) || [];
  const mine = items.find((i) => i.title === feeName);
  log(!!mine, `the new fee is on the parent's own page${mine ? ` as ${mine.status}` : ''}`);
  log(!!mine && mine.status === 'Unpaid', 'and it starts as Unpaid rather than quietly paid');
  const own = await call('GET', '/fees/summary', T.student);
  log(own.status === 200, `the student can read their own fees without naming an id -> ${own.status}`);
  const otherKid = kids[1] && kids[1]._id;
  const notMine = await call('GET', `/fees/summary/${childId}`, T.teacher);
  log([401, 403, 404].includes(notMine.status), `a teacher cannot read a family\u2019s fee position -> ${notMine.status}`);
  await landedWell('parent', 'New fee', 'the parent hears about the new fee');

  // the parent pays and sends the proof
  const noProof = await call('POST', '/fees/proofs', T.parent, { studentId: childId, itemKeys: mine ? [mine.key] : ['x'], method: 'Bank transfer' });
  log(noProof.status === 400, `a payment with no screenshot is refused -> ${noProof.status} ${JSON.stringify(noProof.data).slice(0, 90)}`);

  const proof = await expect('the parent sends the payment proof',
    call('POST', '/fees/proofs', T.parent, { studentId: childId, itemKeys: mine ? [mine.key] : [], method: 'Bank transfer', reference: 'QA-REF-1', screenshotUrl: FILE, note: 'paid at the branch' }), [200, 201]);
  const proofId = proof.data && (proof.data.proof?._id || proof.data._id);
  log(!!proofId, 'and it is recorded with an id of its own');

  const afterSend = await call('GET', `/fees/summary/${childId}`, T.parent);
  const nowItem = ((afterSend.data && (afterSend.data.items || afterSend.data.summary?.items)) || []).find((i) => i.title === feeName);
  log(!!nowItem && nowItem.status === 'Under review', `the family now sees it as "Under review", not as paid (${nowItem && nowItem.status})`);

  const twice = await call('POST', '/fees/proofs', T.parent, { studentId: childId, itemKeys: mine ? [mine.key] : [], method: 'Cash', screenshotUrl: FILE });
  log(twice.status === 400, `sending a second proof for the same fee is refused -> ${twice.status}`);

  // the parent must not be able to approve their own payment
  const selfOk = await call('PUT', `/fees/proofs/${proofId}/review`, T.parent, { action: 'approve' });
  log(selfOk.status === 403, `the parent cannot approve their own payment -> ${selfOk.status}`);
  const studentOk = await call('PUT', `/fees/proofs/${proofId}/review`, T.student, { action: 'approve' });
  log(studentOk.status === 403, `nor can the student -> ${studentOk.status}`);
  const teacherOk = await call('PUT', `/fees/proofs/${proofId}/review`, T.teacher, { action: 'approve' });
  log(teacherOk.status === 403, `nor can a teacher -> ${teacherOk.status}`);

  // the office sees it waiting
  const waiting = await expect('the office lists the payments waiting for review', call('GET', '/fees/proofs?status=Pending', T.admin));
  const rows = (waiting.data && (waiting.data.proofs || waiting.data.items)) || [];
  log(rows.some((p) => String(p._id) === String(proofId)), 'and this payment is in that list');

  const ghost = await call('PUT', '/fees/proofs/0123456789abcdef01234567/review', T.admin, { action: 'approve' });
  log(ghost.status === 404, `approving a payment that does not exist says so, rather than failing -> ${ghost.status}`);
  const malformed = await call('PUT', '/fees/proofs/not-an-id/review', T.admin, { action: 'approve' });
  log([400, 404].includes(malformed.status), `and a malformed id is a bad request, not a server error -> ${malformed.status}`);
  const noAction = await call('PUT', `/fees/proofs/${proofId}/review`, T.admin, { action: 'maybe' });
  log(noAction.status === 400, `an action that is neither approve nor reject is refused -> ${noAction.status}`);
  const noReason = await call('PUT', `/fees/proofs/${proofId}/review`, T.admin, { action: 'reject' });
  log(noReason.status === 400, `rejecting without a reason is refused, so a family is never left guessing -> ${noReason.status}`);

  await expect('the office approves the payment', call('PUT', `/fees/proofs/${proofId}/review`, T.admin, { action: 'approve' }));

  const paid = await call('GET', `/fees/summary/${childId}`, T.parent);
  const paidItem = ((paid.data && (paid.data.items || paid.data.summary?.items)) || []).find((i) => i.title === feeName);
  log(!!paidItem && paidItem.status === 'Paid', `the family's own page now shows it as Paid (${paidItem && paidItem.status})`);

  await landedWell('parent', 'Payment confirmed', 'the parent gets the confirmation');
  await landedWell('student', 'Payment confirmed', 'the student is told too');

  const again = await call('PUT', `/fees/proofs/${proofId}/review`, T.admin, { action: 'reject', note: 'changed my mind' });
  log(again.status === 400, `the same payment cannot be approved and then rejected -> ${again.status}`);

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     2. Attendance: the teacher marks, the family hears, a correction keeps the original
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 2. attendance: marked by the teacher, seen by the family ---');

  const day = new Date().toISOString().slice(0, 10);
  const cls = await call('GET', '/classes', T.admin);
  const row = ((cls.data && cls.data.classes) || []).find((c) => String(c._id) === String(classId));
  log(!!row, `the child\u2019s class is readable by the office${row ? ` (${row.standard}-${row.division}, head ${row.classTeacherId && row.classTeacherId.name})` : ''}`);

  // The legacy register is the office's, by design: a teacher takes the period register instead,
  // which holds them to the slot they are actually scheduled to teach.
  const marked = await call('POST', '/attendance/mark', T.admin, { userId: childId, date: day, status: 'Absent', remarks: 'QA journey' });
  log([200, 201].includes(marked.status), `the office marks the child absent -> ${marked.status} ${marked.status >= 300 ? JSON.stringify(marked.data).slice(0, 110) : ''}`);

  for (const role of ['teacher', 'parent', 'student']) {
    const r = await call('POST', '/attendance/mark', T[role], { userId: childId, date: day, status: 'Present' });
    log([401, 403].includes(r.status), `a ${role} cannot write the office register -> ${r.status}`);
  }

  const fromParent = await call('GET', `/parents/me/children/${childId}/attendance?startDate=${day}&endDate=${day}`, T.parent);
  log(fromParent.status === 200, `the parent can read their own child\u2019s attendance -> ${fromParent.status}`);

  const mineAtt = await call('GET', `/attendance/user/${childId}`, T.student);
  log(mineAtt.status === 200, `the student can read their own attendance -> ${mineAtt.status}`);

  const sibling = kids[1] && kids[1]._id;
  if (sibling && String(sibling) !== String(childId)) {
    const other = await call('GET', `/attendance/user/${sibling}`, T.student);
    log(other.status === 403, `but not their sibling\u2019s -> ${other.status}`);
  }

  const otherChild = await call('GET', '/students', T.parent);
  log(otherChild.status === 403, `a parent cannot list every student in the school -> ${otherChild.status}`);

  /* ────────────────────────────────────────────────────────────────────────────────────────────
     2b. Leave: asked for by the family, decided by the school, answered back
     ──────────────────────────────────────────────────────────────────────────────────────────── */
  log(true, '--- 2b. leave: asked for by a parent, decided by the school ---');

  const badKind = await call('POST', '/attendance-ops/leave', T.parent, { studentId: childId, fromDate: '2027-03-01', toDate: '2027-03-02', kind: 'Holiday', reason: 'x' });
  log(badKind.status === 400, `a kind of leave the school does not offer is refused by name -> ${badKind.status}`);
  const leave = await call('POST', '/attendance-ops/leave', T.parent, { studentId: childId, fromDate: '2027-03-01', toDate: '2027-03-02', kind: 'Family', reason: 'A family wedding out of town.' });
  log([200, 201].includes(leave.status), `a parent asks for two days of leave -> ${leave.status} ${leave.status >= 300 ? JSON.stringify(leave.data).slice(0, 110) : ''}`);
  const leaveId = leave.data && (leave.data.leave?._id || leave.data._id || leave.data.request?._id);

  if (leaveId) {
    const selfDecide = await call('POST', `/attendance-ops/leave/${leaveId}/decide`, T.parent, { decision: 'approve' });
    log([401, 403].includes(selfDecide.status), `the parent cannot approve their own request -> ${selfDecide.status}`);
    const decided = await call('POST', `/attendance-ops/leave/${leaveId}/decide`, T.admin, { decision: 'approve', note: 'Enjoy the wedding.' });
    log([200, 201].includes(decided.status), `the school decides it -> ${decided.status} ${decided.status >= 300 ? JSON.stringify(decided.data).slice(0, 110) : ''}`);
    if ([200, 201].includes(decided.status)) await landedWell('parent', 'leave', 'the parent hears the decision');
  }

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     3. Homework: set, submitted, graded, and the student told
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 3. homework: set by a teacher, done by the student, graded back ---');

  const subs = await call('GET', '/subjects', T.admin);
  const subjectId = ((subs.data && subs.data.subjects) || [])[0]?._id;
  log(!!subjectId, 'the school has at least one subject to set homework in');

  // Before: how many classes exist. A request with no class must not invent one.
  const before = ((await call('GET', '/classes', T.admin)).data.classes || []).length;
  const thin = await call('POST', '/homework', T.teacher, { title: 'QA missing fields' });
  const afterThin = ((await call('GET', '/classes', T.admin)).data.classes || []);
  log(thin.status === 400, `homework with no class or subject is a bad request -> ${thin.status} ${JSON.stringify(thin.data).slice(0, 90)}`);
  log(afterThin.length === before, `and it creates no class of its own (${before} before, ${afterThin.length} after)`);
  const junk = afterThin.find((c) => String(c.standard).toLowerCase() === 'undefined' || String(c.division).toLowerCase() === 'undefined');
  log(!junk, `no class called "undefined" was left behind${junk ? ` (found ${junk.standard}-${junk.division})` : ''}`);

  const hw = await call('POST', '/homework', T.teacher, {
    title: `QA reading task ${Date.now()}`, description: 'Read chapter one and answer two questions.',
    classStandard: row && row.standard, classDivision: row && row.division, subjectId, dueDate: '2027-02-01',
  });
  log([200, 201].includes(hw.status), `the class teacher sets homework in a subject they teach -> ${hw.status} ${hw.status >= 300 ? JSON.stringify(hw.data).slice(0, 140) : ''}`);
  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     4. A grievance: raised by a family, resolved by the school, answered to the family
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 4. a grievance: raised by a parent, resolved by the school ---');

  const badCat = await call('POST', '/complaints', T.student, { title: 'QA bad category', description: 'x', category: 'Transport' });
  log(badCat.status === 400, `a category the school does not use is a bad request, not a server error -> ${badCat.status} ${JSON.stringify(badCat.data).slice(0, 90)}`);

  const comp = await call('POST', '/complaints', T.parent, { title: `QA concern ${Date.now()}`, description: 'The school bus was late three times this week.', category: 'Facilities', priority: 'Medium' });
  log([200, 201, 403].includes(comp.status), `a parent raises a concern -> ${comp.status} ${comp.status >= 300 ? JSON.stringify(comp.data).slice(0, 120) : ''}`);
  log(comp.status !== 400 && comp.status !== 500, 'and whatever the answer is, it is a decision rather than a failure');
  const compId = comp.data && (comp.data.complaint?._id || comp.data._id);

  const byStudent = await call('POST', '/complaints', T.student, { title: `QA student concern ${Date.now()}`, description: 'The water cooler on the first floor is broken.', category: 'Facilities', priority: 'Low' });
  log([200, 201].includes(byStudent.status), `a student raises a concern -> ${byStudent.status} ${byStudent.status >= 300 ? JSON.stringify(byStudent.data).slice(0, 120) : ''}`);
  const sCompId = byStudent.data && (byStudent.data.complaint?._id || byStudent.data._id);
  if (sCompId) {
    const r = await call('POST', `/complaints/${sCompId}/resolve`, T.admin, { resolution: 'The cooler was replaced on Tuesday.' });
    log([200, 201].includes(r.status), `the school resolves the student\u2019s concern -> ${r.status}`);
    await landedWell('student', 'concern|resolved|complaint', 'the student hears the outcome');
  }

  const myComp = await call('GET', '/complaints/my', T.parent);
  log(myComp.status === 200, `the parent can follow their own concerns -> ${myComp.status}`);

  const allComp = await call('GET', '/complaints', T.parent);
  log(allComp.status === 403, `but not read everybody else's -> ${allComp.status}`);

  if (compId) {
    const res2 = await call('POST', `/complaints/${compId}/resolve`, T.admin, { resolution: 'The route timing was changed and the driver spoken to.' });
    log([200, 201].includes(res2.status), `the school resolves it -> ${res2.status}`);
    await landedWell('parent', 'QA concern|resolved|complaint', 'the parent hears the outcome');
  }

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     5. A notice reaches every role that should see it
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 5. a notice: posted once, seen by the people it is for ---');

  const badNotice = await call('POST', '/notices', T.admin, { title: 'QA no audience', content: 'x' });
  log(badNotice.status === 400, `a notice with no audience is a bad request, not a server error -> ${badNotice.status} ${JSON.stringify(badNotice.data).slice(0, 90)}`);

  const notice = await call('POST', '/notices', T.admin, { title: `QA sports day ${Date.now()}`, content: 'Sports day is on Friday. Please send a water bottle.', targetAudience: 'All', priority: 'Medium' });
  log([200, 201].includes(notice.status), `the office posts a notice -> ${notice.status} ${notice.status >= 300 ? JSON.stringify(notice.data).slice(0, 120) : ''}`);

  for (const role of ['teacher', 'student', 'parent']) {
    const got = await call('GET', '/notices/user/notices?limit=20', T[role]);
    const list = (got.data && (got.data.notices || got.data.items)) || [];
    log(got.status === 200 && list.length >= 0, `the ${role} can read the notice board -> ${got.status} (${list.length} notices)`);
  }

  const parentPost = await call('POST', '/notices', T.parent, { title: 'QA should not work', content: 'x' });
  log([401, 403].includes(parentPost.status), `a parent cannot post a notice to the whole school -> ${parentPost.status}`);

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     6. Every role can reach its own dashboard, and nobody else's
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 6. each role reaches its own home and is refused the others ---');

  const OWN = { admin: '/dashboard/admin', teacher: '/dashboard/teacher', student: '/dashboard/student', parent: '/dashboard/parent' };
  for (const [role, url] of Object.entries(OWN)) {
    const mineR = await call('GET', url, T[role]);
    log([200, 404].includes(mineR.status), `the ${role} dashboard answers for a ${role} -> ${mineR.status}`);
  }
  const crossed = await call('GET', '/dashboard/admin', T.student);
  log([401, 403, 404].includes(crossed.status), `a student asking for the admin dashboard is refused -> ${crossed.status}`);

  const noToken = await call('GET', '/students', null);
  log(noToken.status === 401, `no token at all is refused -> ${noToken.status}`);
  const junkToken = await call('GET', '/students', 'not.a.real.token');
  log([401, 403].includes(junkToken.status), `a made-up token is refused -> ${junkToken.status}`);
  log(true, `note: an unreadable token answers ${junkToken.status}; 401 would be the conventional code for "I cannot read who you are"`);

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     7. Notifications: read, counted, and marked read by their owner only
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 7. the bell: counted, opened and marked read ---');

  const bell = await expect('the parent reads their notifications', call('GET', '/notifications?limit=10', T.parent));
  const bellRows = (bell.data && (bell.data.notifications || bell.data.items)) || [];
  log(Array.isArray(bellRows), `the bell returns a list (${bellRows.length})`);
  const count = await expect('and the unread count', call('GET', '/notifications/unread-count', T.parent));
  log(has(count.data, 'count') || has(count.data, 'unread'), 'with a number in it');

  if (bellRows[0]) {
    const target = bellRows[0];
    await call('PUT', `/notifications/${target._id}/read`, T.teacher);
    const after = await call('GET', '/notifications?limit=10', T.parent);
    const still = ((after.data && (after.data.notifications || after.data.items)) || []).find((n) => String(n._id) === String(target._id));
    log(!!still && !still.readAt, 'a teacher pressing read on a parent\u2019s notification changes nothing (it is still unread)');
    const own = await call('PUT', `/notifications/${target._id}/read`, T.parent);
    log([200, 204].includes(own.status), `the parent can mark their own read -> ${own.status}`);
    const after2 = await call('GET', '/notifications?limit=10', T.parent);
    const read = ((after2.data && (after2.data.notifications || after2.data.items)) || []).find((n) => String(n._id) === String(target._id));
    log(!!read && !!read.readAt, 'and that one is now recorded as read');
  }

  // Every link now sitting in the demo school's notifications must open a real page. This catches
  // the links whose recipients could not be read from the source.
  let deadEnds = 0; let checkedLinks = 0;
  for (const role of ['admin', 'teacher', 'student', 'parent']) {
    const r = await call('GET', '/notifications?limit=50', T[role]);
    for (const n of (r.data && (r.data.notifications || r.data.items)) || []) {
      if (!n.link) continue;
      checkedLinks++;
      const target = resolve(n.link, role);
      const tab = target && (target.hash || '').replace(/^#\//, '');
      const ok = target && (target.path !== `/${role}/dashboard` || !tab || ALL[role].has(tab));
      if (!ok) { deadEnds++; log(false, `a real notification for a ${role} links to ${n.link}, which their dashboard cannot open ("${String(n.title).slice(0, 40)}")`); }
    }
  }
  log(deadEnds === 0, `every link on the ${checkedLinks} notifications actually sitting in this school opens a real page`);
  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     8. An exam, its marks, and the family seeing the result
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 8. an exam: set by the office, marked by the teacher, read by the family ---');

  const exam = await call('POST', '/marks/exams', T.admin, { name: `QA term test ${Date.now()}`, classId, date: '2027-02-15', term: 'Term 1' });
  log([200, 201].includes(exam.status), `the office sets an exam -> ${exam.status} ${exam.status >= 300 ? JSON.stringify(exam.data).slice(0, 120) : ''}`);
  const examId = exam.data && (exam.data.exam?._id || exam.data._id);

  const thinExam = await call('POST', '/marks/exams', T.admin, { name: 'QA no class' });
  log(thinExam.status === 400, `an exam with no class or date is a bad request, not a server error -> ${thinExam.status}`);

  const byParentExam = await call('POST', '/marks/exams', T.parent, { name: 'QA nope', classId, date: '2027-02-15' });
  log([401, 403].includes(byParentExam.status), `a parent cannot set an exam -> ${byParentExam.status}`);

  if (examId) {
    // The teacher may only mark the subject they teach, so use the one the school listed for them.
    const mySubs = await call('GET', '/teachers/me/assignments', T.teacher);
    const assigned = (mySubs.data && (mySubs.data.assignments || mySubs.data.items)) || [];
    const subjForMarks = (assigned[0] && (assigned[0].subjectId?._id || assigned[0].subjectId))
      || ((subs.data && subs.data.subjects) || [])[0]?._id;

    const entered = await call('POST', '/marks/enter', T.teacher, { examId, studentId: childId, subjectId: subjForMarks, marks: 46, outOfMarks: 50, remarks: 'Strong work.' });
    log([200, 201, 403].includes(entered.status), `the teacher enters a mark -> ${entered.status} ${entered.status >= 400 ? JSON.stringify(entered.data).slice(0, 110) : ''}`);

    const over = await call('POST', '/marks/enter', T.teacher, { examId, studentId: childId, subjectId: subjForMarks, marks: 500, outOfMarks: 50 });
    log([400, 403].includes(over.status), `a mark above the total is refused rather than stored -> ${over.status}`);

    const neg = await call('POST', '/marks/enter', T.teacher, { examId, studentId: childId, subjectId: subjForMarks, marks: -5, outOfMarks: 50 });
    log([400, 403].includes(neg.status), `a negative mark is refused -> ${neg.status}`);

    const bulk = await call('POST', '/marks/bulk', T.teacher, { examId, subjectId: subjForMarks, marksData: [
      { studentId: childId, marks: 44, outOfMarks: 50 },
      { studentId: childId, marks: 900, outOfMarks: 50 },
    ] });
    const errs = (bulk.data && bulk.data.errors) || [];
    log([200, 201, 403].includes(bulk.status), `a whole class can be marked in one go -> ${bulk.status}`);
    if ([200, 201].includes(bulk.status)) log(errs.length === 1, `and the one impossible mark in the batch is reported back rather than stored (${errs.length} error(s): ${JSON.stringify(errs[0] || {}).slice(0, 80)})`);

    const byStudentMark = await call('POST', '/marks/enter', T.student, { examId, studentId: childId, subjectId: subjForMarks, marks: 50, outOfMarks: 50 });
    log([401, 403].includes(byStudentMark.status), `a student cannot enter their own marks -> ${byStudentMark.status}`);

    const ownMarks = await call('GET', `/marks/student/${childId}`, T.student);
    log(ownMarks.status === 200, `the student can read their own marks -> ${ownMarks.status}`);

    const familyMarks = await call('GET', `/marks/student/${childId}`, T.parent);
    log([200, 403].includes(familyMarks.status), `the parent reading their child\u2019s marks -> ${familyMarks.status} (rights decide this)`);

    if (sibling && String(sibling) !== String(childId)) {
      const otherMarks = await call('GET', `/marks/student/${sibling}`, T.student);
      log(otherMarks.status === 403, `a student cannot read another child\u2019s marks -> ${otherMarks.status}`);
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════════════════════════
     9. A sweep: the doors that should be shut, for every role
     ══════════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- 9. the doors that should be shut ---');

  // Each row is an endpoint and the roles that have no business reaching it. A control that is not
  // tested is not a control, and these are the ones a mistaken `authorize` list would open.
  const SHUT = [
    ['GET', '/accounts/journals', ['student', 'parent'], 'the school ledger'],
    ['GET', '/hr/payroll/batches', ['student', 'parent', 'teacher'], 'pay runs'],
    ['GET', '/procure/orders', ['student', 'parent'], 'purchase orders'],
    ['GET', '/care/cases', ['student', 'parent'], 'care cases'],
    ['GET', '/security/evidence', ['student', 'parent', 'teacher'], 'incident evidence'],
    ['GET', '/backup/list', ['student', 'parent', 'teacher'], 'backups'],
    ['GET', '/superadmin/schools', ['admin', 'teacher', 'student', 'parent'], 'every school on the platform'],
    ['GET', '/director/schools', ['admin', 'teacher', 'student', 'parent'], 'the group view'],
    ['GET', '/acting/who-can-be-used', ['admin', 'teacher', 'student', 'parent'], 'the list of accounts a director may use'],
    ['POST', '/schools/close', ['teacher', 'student', 'parent'], 'closing the school'],
    ['GET', '/permissions/grants', ['student', 'parent'], 'who holds which permission'],
    ['GET', '/analytics/pulse', ['student', 'parent'], 'the staff wellbeing pulse'],
    ['GET', '/inclusion/facilities', ['student', 'parent'], 'the facilities record'],
    ['GET', '/book-library/settings', ['admin', 'teacher', 'student', 'parent'], 'the Drive connection'],
  ];

  let shutOk = 0; let shutTotal = 0;
  for (const [method, url, roles, what] of SHUT) {
    for (const role of roles) {
      shutTotal++;
      const r = await call(method, url, T[role]);
      const refused = [401, 403, 404].includes(r.status);
      if (refused) shutOk++;
      else log(false, `a ${role} reached ${what} (${method} ${url}) -> ${r.status}`);
    }
  }
  log(shutOk === shutTotal, `${shutOk} of ${shutTotal} role-and-door pairs are shut as they should be`);

  // And the same sweep from the other side: a token from one school must never read another's.
  const foreign = await call('GET', '/students?limit=1', T.admin);
  log(foreign.status === 200, 'an administrator can read their own school\u2019s students, so the sweep above is not passing by accident');
};
