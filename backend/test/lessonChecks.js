// Lesson plans and the templates they start from (M03).
//
// The rule being held down is the one the rest of the product already uses: whoever writes a thing
// does not approve it. It is checked on the server rather than trusted to the screen, and the
// review tray is checked for whether it hides the reviewer's own plans — a tray that shows work
// you cannot act on is a tray people stop reading.
//
// The second rule is that a plan cannot be built on material its author may not see, because the
// alternative is a plan that fails in front of a class.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const S = tokens.student;
  const Lesson = mongoose.model('Lesson');
  const Teacher = mongoose.model('Teacher');
  const Class = mongoose.model('Class');
  const ContentItem = mongoose.model('ContentItem');
  const School = mongoose.model('School');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));

  // The class this teacher actually teaches, so the suite is not testing against a class they
  // would be refused for other reasons.
  const me = await Teacher.findOne({ schoolId: school._id, email: 'sara.khan@demo.school' });
  const myClassId = sid(me?.classTeacherOf || (me?.classIds || [])[0]
    || (me?.subjectClassAssignments || []).map((a) => a && a.classId).filter(Boolean)[0]);
  // Both demo classes are hers, so the one she does not teach is made here. Picking an existing
  // class would have tested nothing: the check would pass for the wrong reason.
  const other = await Class.create({
    schoolId: school._id, name: 'Not hers', standard: '11', division: 'Z', academicYear: '2026-2027',
  });

  log(true, '--- a template, and what it asks to be filled in ---');

  const asTeacher = await call('POST', '/lessons', T, { title: 'My own template', isTemplate: true });
  log(asTeacher.status === 403, 'a teacher cannot write a template, because it sets the shape for everyone');

  const tpl = await expect('the school sets up a template', call('POST', '/lessons', A, {
    title: 'Science practical',
    isTemplate: true,
    sections: [
      { heading: 'Safety', body: '', required: true },
      { heading: 'Method', body: '', required: true },
      { heading: 'Extension', body: '', required: false },
    ],
  }));
  log(tpl.data.isTemplate === true && !tpl.data.classId && !tpl.data.onDate,
    'a template has no class and no date, because it is a shape rather than a lesson');

  log(true, '--- writing a plan ---');

  const noClass = await call('POST', '/lessons', T, { title: 'Floating lesson' });
  log(noClass.status === 400, 'a plan with no class is refused');
  const notMine = await call('POST', '/lessons', T, { title: 'A class that is not hers', classId: other._id });
  log(notMine.status === 403 && /do not teach/i.test(notMine.data.message || ''),
    'and a teacher cannot plan for a class they do not teach');
  const badDate = await call('POST', '/lessons', T, { title: 'Bad date', classId: myClassId, onDate: '14/03/2026' });
  log(badDate.status === 400 && /2026-03-14/.test(badDate.data.message || ''),
    'a date in the wrong shape is refused, and the message shows the shape wanted');

  const plan = await expect('the teacher starts from the template', call('POST', '/lessons', T, {
    title: 'Separating mixtures',
    classId: myClassId,
    templateId: tpl.data._id,
    onDate: '2026-03-14',
  }));
  const planId = plan.data._id;
  log((plan.data.sections || []).length === 3, 'the template’s sections come across');
  log((plan.data.sections || []).filter((s) => s.required).length === 2, 'including which of them must be filled in');
  log(plan.data.state === 'Draft' && sid(plan.data.authorId), 'it starts as a draft with its author recorded');

  log(true, '--- submitting it ---');

  const earlySubmit = await call('POST', `/lessons/${planId}/submit`, T);
  log(earlySubmit.status === 400 && /Safety/.test(earlySubmit.data.message || '') && /Method/.test(earlySubmit.data.message || ''),
    'a plan whose template sections are still empty cannot be submitted, and they are named');

  await expect('the teacher fills the sections in', call('PATCH', `/lessons/${planId}`, T, {
    sections: [
      { heading: 'Safety', body: 'Goggles on. No open flame near the ethanol.', required: true },
      { heading: 'Method', body: 'Filter the sand and water mixture, then evaporate.', required: true },
      { heading: 'Extension', body: '', required: false },
    ],
  }));
  const noOutcome = await call('POST', `/lessons/${planId}/submit`, T);
  log(noOutcome.status === 400 && /outcome/i.test(noOutcome.data.message || ''),
    'and one tagged to no outcome still cannot, because coverage reporting would never see it');

  // Something to tag it to.
  const fw = await expect('a framework to tag against', call('POST', '/curriculum-map/frameworks', A,
    { code: 'LESSON-FW', title: 'Science outcomes', origin: 'School' }));
  const out1 = await expect('an outcome', call('POST', `/curriculum-map/frameworks/${fw.data._id}/outcomes`, A,
    { code: 'S1', statement: 'Students will be able to separate a mixture by filtration' }));
  await expect('the plan is tagged', call('PATCH', `/lessons/${planId}`, T, { outcomeIds: [out1.data.outcome._id] }));

  const submitted = await expect('and submits it', call('POST', `/lessons/${planId}/submit`, T));
  log(submitted.data.state === 'Submitted' && submitted.data.submittedAt, 'it is submitted, with the time recorded');

  const editWhileWaiting = await call('PATCH', `/lessons/${planId}`, T, { title: 'Changed while waiting' });
  log(editWhileWaiting.status === 400 && /waiting to be reviewed/i.test(editWhileWaiting.data.message || ''),
    'and cannot be quietly changed while it is waiting to be reviewed');

  log(true, '--- whoever wrote it does not approve it ---');

  const selfApprove = await call('POST', `/lessons/${planId}/review`, T, { approve: true });
  log(selfApprove.status === 403, 'the author cannot approve their own plan');
  log(/wrote a plan cannot/i.test(selfApprove.data.message || '') && /another member of staff/i.test(selfApprove.data.message || ''),
    'and the refusal says who should do it instead');

  const tray = await expect('the review tray', call('GET', '/lessons/pending', A));
  log(tray.data.waiting >= 1, 'the plan is waiting in it');
  const ownTray = await call('GET', '/lessons/pending', T);
  log((ownTray.data.lessons || []).every((l) => sid(l._id) !== sid(planId)),
    'the author’s own tray does not show it, because they cannot act on it');
  log(ownTray.data.mineWaiting >= 1, 'though they are told it is waiting on somebody else');

  const returnedNoReason = await call('POST', `/lessons/${planId}/review`, A, { approve: false });
  log(returnedNoReason.status === 400, 'returning a plan without saying why is refused');

  const returned = await expect('it is returned with a reason', call('POST', `/lessons/${planId}/review`, A,
    { approve: false, note: 'Say what the learners do while the evaporation runs.' }));
  log(returned.data.state === 'Returned' && /evaporation/.test(returned.data.reviewNote || ''),
    'the reason travels with it, so it can be fixed');
  log(sid(returned.data.reviewedById) && returned.data.reviewedByName, 'and who reviewed it is recorded');

  await expect('the teacher fixes it', call('PATCH', `/lessons/${planId}`, T, { minutes: 40 }));
  await expect('and submits again', call('POST', `/lessons/${planId}/submit`, T));
  const approved = await expect('this time it is approved', call('POST', `/lessons/${planId}/review`, A, { approve: true }));
  log(approved.data.state === 'Approved', 'it is approved');

  const editApproved = await call('PATCH', `/lessons/${planId}`, T, { title: 'Changed after approval' });
  log(editApproved.status === 400 && /approved/i.test(editApproved.data.message || ''),
    'an approved plan cannot be edited behind the reviewer’s back');

  const reviewTwice = await call('POST', `/lessons/${planId}/review`, A, { approve: true });
  log(reviewTwice.status === 400, 'and it cannot be reviewed twice');

  log(true, '--- a plan cannot be built on material its author may not see ---');

  const hidden = await expect('something with no terms recorded',
    call('POST', '/content', A, { title: 'Unverified scan', source: 'text', body: 'x' }));
  const refused = await call('POST', '/lessons', T, {
    title: 'Lesson on a scan', classId: myClassId, contentIds: [hidden.data.item._id],
  });
  log(refused.status === 403 && /Unverified scan/.test(refused.data.message || ''),
    'a teacher cannot put an item they are not shown into a plan, and the refusal names it');

  const fine = await expect('something they may use',
    call('POST', '/content', A, { title: 'Filtration diagram', source: 'text', body: 'y', licence: 'owned', usableBy: 'school' }));
  await call('PATCH', `/content/${fine.data.item._id}`, A, { state: 'Published' });
  const withContent = await expect('and one they may', call('POST', '/lessons', T, {
    title: 'Lesson with a diagram', classId: myClassId, contentIds: [fine.data.item._id], outcomeIds: [out1.data.outcome._id],
  }));
  log((withContent.data.contentIds || []).length === 1, 'material they may see goes in');

  // The honest case: a licence that lapses after the plan was written.
  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const yesterday = new Date(new Date(`${today}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  await ContentItem.updateOne({ _id: fine.data.item._id }, { $set: { licence: 'licensed', expiresOn: yesterday } });
  const stale = await expect('the plan is opened after the licence lapsed', call('GET', `/lessons/${withContent.data._id}`, T));
  const row = (stale.data.content || [])[0];
  log(row && row.usable === false, 'the item shows as unusable rather than vanishing from the plan');
  log(row && /licence for this ended/i.test(row.refusal || ''), 'with the reason, so the teacher can find something else before the lesson');

  log(true, '--- who may read a plan ---');

  const notForLearners = await call('GET', '/lessons', S);
  log(notForLearners.status === 403, 'a learner has no access to lesson plans');

  const otherTeacherDraft = await Lesson.create({
    schoolId: school._id, title: 'Another teacher’s draft', classId: myClassId,
    authorId: new mongoose.Types.ObjectId(), authorName: 'Someone Else', state: 'Draft',
  });
  const peek = await call('GET', `/lessons/${otherTeacherDraft._id}`, T);
  log(peek.status === 403, 'a teacher does not read another teacher’s draft');
  const list = await call('GET', '/lessons', T);
  log(!((list.data || []).some((l) => sid(l._id) === sid(otherTeacherDraft._id))),
    'nor does it appear in their list');
  const adminPeek = await call('GET', `/lessons/${otherTeacherDraft._id}`, A);
  log(adminPeek.status === 200, 'an administrator can read it, because somebody has to be able to review it');

  log(true, '--- coverage can now see the plan ---');

  const cov = await expect('coverage against the framework', call('GET', `/curriculum-map/frameworks/${fw.data._id}/coverage`, A));
  const covered = (cov.data.rows || []).find((r) => sid(r.outcomeId) === sid(out1.data.outcome._id));
  log(covered && covered.plannedCount >= 1, 'the approved plan counts towards its outcome');
  log((cov.data.gaps || []).every((g) => sid(g.outcomeId) !== sid(out1.data.outcome._id)),
    'so that outcome is no longer a gap');
};
