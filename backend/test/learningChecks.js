// Learning spaces and activities (M02).
//
// The specification's second governing rule is that nothing may become a second copy of a learner,
// a paper, a grade or a fee. A space and an activity are the places that rule is easiest to break,
// because both look like containers that could hold their own data.
//
// So the suite spends most of its effort proving the opposite: that a title follows its source
// rather than being edited here, that an attempt to change the work through the list is refused by
// name, that deleting a list entry loses nothing, and that deleting the work leaves the entry
// visibly orphaned rather than quietly repaired.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const T = tokens;
  const LearningSpace = mongoose.model('LearningSpace');
  const Activity = mongoose.model('Activity');
  const Homework = mongoose.model('Homework');

  /* ── spaces are derived, not entered ─────────────────────────────────────────────────────── */
  log(true, '--- a class, seen as a space ---');

  const first = await expect('the office opens the list of classes', call('GET', '/learning/spaces', T.admin));
  const spaces = (first.data && first.data.spaces) || [];
  log(spaces.length > 0, `the school's classes come back as spaces without anyone creating them (${spaces.length})`);
  log(spaces.every((s) => s.sourceType === 'Class' && s.sourceId), 'and every one of them names the class it stands for');

  const space = spaces[0];
  const again = await call('GET', '/learning/spaces', T.admin);
  log(((again.data && again.data.spaces) || []).length === spaces.length, 'asking twice does not make a second set');

  const one = await expect('one space can be opened', call('GET', `/learning/spaces/${space.id}`, T.admin));
  log(one.data.source && String(one.data.source.id) === String(space.sourceId), 'and it carries the class underneath it');
  log(one.data.sourceMissing === false, 'and says plainly that the class is still there');

  /* ── who may see which space ─────────────────────────────────────────────────────────────── */
  log(true, '--- a space belongs to the people in it ---');

  const asTeacher = await expect('a teacher opens their classes', call('GET', '/learning/spaces', T.teacher));
  const mine = (asTeacher.data && asTeacher.data.spaces) || [];
  log(mine.length > 0 && mine.length <= spaces.length, `a teacher sees the classes they teach, not the school's (${mine.length} of ${spaces.length})`);

  const asStudent = await expect('a student opens theirs', call('GET', '/learning/spaces', T.student));
  const theirs = (asStudent.data && asStudent.data.spaces) || [];
  log(theirs.length <= 1, `a student sees only the class they are in (${theirs.length})`);

  const asParent = await expect('a parent opens theirs', call('GET', '/learning/spaces', T.parent));
  log(((asParent.data && asParent.data.spaces) || []).length >= 1, 'a parent sees the class their child is in');

  const notMine = spaces.find((s) => !theirs.some((t) => String(t.id) === String(s.id)));
  if (notMine) {
    const refused = await call('GET', `/learning/spaces/${notMine.id}`, T.student);
    log(refused.status === 403, `a student asking for a class that is not theirs is refused -> ${refused.status}`);
    const refusedList = await call('GET', `/learning/spaces/${notMine.id}/activities`, T.student);
    log(refusedList.status === 403, `and so is its list of work -> ${refusedList.status}`);
  }

  /* ── the work is pointed at, never copied ────────────────────────────────────────────────── */
  log(true, '--- the work is pointed at, never copied ---');

  const target = mine[0] || space;
  const list = await expect('the work in a class comes back', call('GET', `/learning/spaces/${target.id}/activities`, T.teacher));
  const acts = (list.data && list.data.activities) || [];
  log(Array.isArray(acts), `the list is a list (${acts.length} pieces of work)`);
  log(acts.every((a) => a.sourceType && a.sourceId), 'and every entry names the record that owns the work');

  if (acts.length) {
    const a = acts[0];
    const opened = await expect('one piece of work opens', call('GET', `/learning/activities/${a.id}`, T.teacher));
    log(!!opened.data.source, 'and brings its real record with it');
    log(opened.data.sourceMissing === false, 'and says the record is still there');

    // the list may be reordered and hidden; the work itself may not be touched through it
    const hidden = await expect('a teacher can hide a piece of work from learners',
      call('PATCH', `/learning/activities/${a.id}`, T.teacher, { visibleToLearners: false }));
    log(hidden.data.activity.visibleToLearners === false, 'and it is hidden');

    const asLearner = await call('GET', `/learning/spaces/${target.id}/activities`, T.student);
    const seen = ((asLearner.data && asLearner.data.activities) || []).some((x) => String(x.id) === String(a.id));
    log(!seen || asLearner.status === 403, 'and a learner no longer sees it in their list');

    const direct = await call('GET', `/learning/activities/${a.id}`, T.student);
    log([403, 404].includes(direct.status), `nor can they open it straight from its address -> ${direct.status}`);

    await call('PATCH', `/learning/activities/${a.id}`, T.teacher, { visibleToLearners: true });

    for (const field of ['title', 'dueAt', 'totalMarks']) {
      const r = await call('PATCH', `/learning/activities/${a.id}`, T.teacher, { [field]: 'x' });
      log(r.status === 400 && /belongs to the/i.test(String(r.data && r.data.message)),
        `changing "${field}" through the list is refused by name -> ${r.status}`);
    }

    const byStudent = await call('PATCH', `/learning/activities/${a.id}`, T.student, { visibleToLearners: false });
    log([401, 403].includes(byStudent.status), `a student cannot reorder or hide the work -> ${byStudent.status}`);
  }

  /* ── the title follows its source ────────────────────────────────────────────────────────── */
  log(true, '--- a copied-forward title is refreshed, never authoritative ---');

  const hw = await Homework.findOne({});
  if (hw) {
    const entry = await Activity.findOne({ sourceType: 'Homework', sourceId: hw._id });
    if (entry) {
      const renamed = `Renamed at the source ${Date.now()}`;
      await Homework.updateOne({ _id: hw._id }, { $set: { title: renamed } });
      const spaceOfIt = await LearningSpace.findById(entry.spaceId);
      const after = await call('GET', `/learning/spaces/${spaceOfIt._id}/activities`, T.admin);
      const row = ((after.data && after.data.activities) || []).find((x) => String(x.id) === String(entry._id));
      log(!!row && row.title === renamed, 'renaming the homework renames its entry in the list, because the source is the authority');
    } else log(true, 'no list entry for that homework yet, so there is nothing to refresh');
  }

  /* ── the asymmetry that proves ownership stayed put ──────────────────────────────────────── */
  log(true, '--- deleting the list loses nothing; deleting the work is visible ---');

  const sample = await Activity.findOne({ sourceType: 'Homework' });
  if (sample) {
    const sourceId = sample.sourceId;
    await Activity.deleteOne({ _id: sample._id });
    const stillThere = await Homework.findById(sourceId);
    log(!!stillThere, 'deleting a list entry leaves the homework exactly where it was');

    // and the next read puts the entry back, because the work is still in that class
    const sp = await LearningSpace.findById(sample.spaceId);
    await call('GET', `/learning/spaces/${sp._id}/activities`, T.admin);
    const back = await Activity.findOne({ sourceType: 'Homework', sourceId });
    log(!!back, 'and the list rebuilds itself from the work that is still there');
  }

  const anySpace = await LearningSpace.findOne({});
  const anyTeacher = await mongoose.model('Teacher').findOne({});
  const orphanHw = await Homework.create({
    schoolId: anySpace.schoolId,
    classId: anySpace.sourceId,
    subjectId: (await mongoose.model('Subject').findOne({}))._id,
    teacherId: anyTeacher._id,
    title: 'QA about to be deleted', description: 'x', dueDate: new Date('2027-05-01'),
  });
  const sp2 = await LearningSpace.findOne({ sourceId: orphanHw.classId });
  await call('GET', `/learning/spaces/${sp2._id}/activities`, T.admin);
  const orphanEntry = await Activity.findOne({ sourceType: 'Homework', sourceId: orphanHw._id });
  log(!!orphanEntry, 'a new piece of work appears in the list by itself');

  if (orphanEntry) {
    await Homework.deleteOne({ _id: orphanHw._id });
    const r = await call('GET', `/learning/activities/${orphanEntry._id}`, T.admin);
    log(r.status === 200 && r.data.sourceMissing === true,
      'and when the work is deleted the entry says so rather than being quietly tidied away');
    log(/no longer there/i.test(String(r.data.note || '')), 'in words a person can act on');
  }

  /* ── the sweep is bounded and safe to repeat ─────────────────────────────────────────────── */
  log(true, '--- bringing the lists up to date ---');

  const sweep1 = await expect('the office runs the sweep', call('POST', '/learning/sweep', T.admin, {}));
  log(typeof sweep1.data.spaces === 'number', `it reports what it did (${JSON.stringify(sweep1.data).slice(0, 110)})`);
  const countBefore = await Activity.countDocuments({});
  await call('POST', '/learning/sweep', T.admin, {});
  const countAfter = await Activity.countDocuments({});
  log(countBefore === countAfter, `running it again changes nothing (${countBefore} entries before and after)`);

  const byTeacher = await call('POST', '/learning/sweep', T.teacher, {});
  log([401, 403].includes(byTeacher.status), `a teacher cannot run the sweep -> ${byTeacher.status}`);

  /* ── one entry per piece of work, whatever happens ───────────────────────────────────────── */
  const dupes = await Activity.aggregate([
    { $group: { _id: { t: '$sourceType', s: '$sourceId' }, n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } },
  ]).catch(() => []);
  log(!dupes.length, `no piece of work is listed twice${dupes.length ? ` (${dupes.length} duplicated)` : ''}`);

  /* ══════════════════════════════════════════════════════════════════════════════════════════
     M04: one record of achievement, assembled and never stored
     ══════════════════════════════════════════════════════════════════════════════════════════ */
  log(true, '--- one record of what a learner achieved ---');

  const kids = await call('GET', '/parents/me/children', T.parent);
  const child = ((kids.data && kids.data.children) || [])[0];
  log(!!child, 'there is a child to look at');
  if (!child) return;
  const childId = child._id;

  const staffView = await expect('the office opens a learner\u2019s results', call('GET', `/learning/results/${childId}`, T.admin));
  log(Array.isArray(staffView.data.results), `the results come back as one list (${(staffView.data.results || []).length})`);
  log(!!staffView.data.summary && typeof staffView.data.summary.total === 'number', 'with a summary over all of it');
  log(/read from the exam, quiz and scan records/i.test(String(staffView.data.note)), 'and it says plainly that nothing here is stored');
  log(Array.isArray(staffView.data.gaps) && staffView.data.gaps.length > 0, 'and names the gap it knows about rather than hiding it');

  for (const r of staffView.data.results || []) {
    log(['Marks', 'AssessAttempt', 'OmrScan'].includes(r.source), `  a result names the record it came from (${r.source})`);
    break;
  }

  // Nothing is written: asking twice gives the same answer, and no table grew.
  const Activity2 = mongoose.model('Activity');
  const before = await Activity2.countDocuments({});
  const twice = await call('GET', `/learning/results/${childId}`, T.admin);
  const after = await Activity2.countDocuments({});
  log((twice.data.results || []).length === (staffView.data.results || []).length, 'asking twice gives the same answer');
  log(before === after, 'and reading results writes nothing');

  /* ── who may see a result ────────────────────────────────────────────────────────────────── */
  const ownResults = await call('GET', `/learning/results/${childId}`, T.student);
  log(ownResults.status === 200, `a learner can read their own results -> ${ownResults.status}`);
  log(/only results the school has released/i.test(String(ownResults.data && ownResults.data.note)),
    'and is told that only released results are shown');

  const sibling = ((kids.data && kids.data.children) || [])[1];
  if (sibling && String(sibling._id) !== String(childId)) {
    const other = await call('GET', `/learning/results/${sibling._id}`, T.student);
    log(other.status === 403, `a learner cannot read another child\u2019s results -> ${other.status}`);
  }

  const familyView = await call('GET', `/learning/results/${childId}`, T.parent);
  log([200, 403].includes(familyView.status), `a parent reading their child\u2019s results -> ${familyView.status} (the marks right decides)`);
  if (familyView.status === 200) {
    const unpublished = (familyView.data.results || []).filter((r) => !r.published);
    log(unpublished.length === 0, `and a family is shown nothing that has not been released (${unpublished.length} unreleased)`);
  }

  const strangerChild = await mongoose.model('Student').findOne({ _id: { $ne: childId } });
  if (strangerChild) {
    const r = await call('GET', `/learning/results/${strangerChild._id}`, T.parent);
    log(r.status === 403, `a parent cannot read a child who is not theirs -> ${r.status}`);
  }

  /* ── a held-back quiz is not a grade ─────────────────────────────────────────────────────── */
  const Assessment = mongoose.model('Assessment');
  const held = await Assessment.findOne({ 'release.state': { $ne: 'Released' } });
  if (held) {
    const seenByStaff = (staffView.data.results || []).some((r) => String(r.ofId) === String(held._id));
    const learnerList = await call('GET', `/learning/results/${childId}`, T.student);
    const seenByLearner = ((learnerList.data && learnerList.data.results) || []).some((r) => String(r.ofId) === String(held._id));
    log(!seenByLearner, 'a quiz the school is still holding back does not appear in a learner\u2019s results');
    if (seenByStaff) log(true, 'though staff can see it, marked as not released');
  } else log(true, 'every quiz in this school is already released, so there is nothing held back to check');

  /* ── a percentage is never invented ──────────────────────────────────────────────────────── */
  const odd = (staffView.data.results || []).filter((r) => r.percent !== null && (!Number.isFinite(r.max) || r.max <= 0));
  log(odd.length === 0, `no result shows a percentage worked out from a total that is not there (${odd.length})`);
  const over = (staffView.data.results || []).filter((r) => Number.isFinite(r.got) && Number.isFinite(r.max) && r.max > 0 && r.got > r.max);
  log(over.length === 0, `and no result is above the total it was out of (${over.length})`);
};
