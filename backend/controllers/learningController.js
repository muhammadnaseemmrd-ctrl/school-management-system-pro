// The learning spaces and the work inside them (M02).
//
// Every reply here is assembled from records that already exist. A space is a Class seen through a
// common shape; an activity is a piece of work pointed at, never copied. So nothing in this file
// can create a second homework, a second paper or a second mark — the worst it can do is list
// something twice, which the unique index prevents.
//
// Who sees what follows the rules already in the product: a teacher sees the classes they teach, a
// student sees the class they are in, a parent sees their own child's class, and an administrator
// sees the school. A learner never sees an activity hidden from learners.

const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const LearningSpace = require('../models/LearningSpace');
const Activity = require('../models/Activity');
const Class = require('../models/Class');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const L = require('../utils/learning/spaces');
const G = require('../utils/learning/grades');

const bad = (res, code, message) => res.status(code).json({ message });

/** The class ids this person may look at, or null for "the whole school". */
async function reachableClassIds(req) {
  const { role, userId, schoolId } = req.user;
  if (role === 'admin') return null;

  if (role === 'teacher') {
    const t = await Teacher.findById(userId);
    if (!t) return [];
    const own = new Set();
    (t.classIds || []).forEach((c) => own.add(String(c)));
    (t.subjectClassAssignments || []).forEach((a) => a && a.classId && own.add(String(a.classId)));
    if (t.classTeacherOf) own.add(String(t.classTeacherOf));
    return [...own];
  }

  if (role === 'student') {
    const s = await Student.findById(userId);
    return s && s.classId ? [String(s.classId)] : [];
  }

  if (role === 'parent') {
    // Resolved exactly as every other family screen resolves it, so a parent sees the same children
    // here as they do everywhere else — including the rights that decide which of them show at all.
    const Parent = require('../models/Parent');
    const guardianRights = require('../utils/guardianRights');
    const parent = await Parent.findById(userId);
    if (!parent || !Array.isArray(parent.children) || !parent.children.length) return [];
    const rightsBy = await guardianRights.resolveForParent(schoolId, parent, parent.children);
    const visible = parent.children.filter((id) => {
      const r = rightsBy.get(String(id));
      return r && r.rights && r.rights.viewInfo;
    });
    const kids = await Student.find({ _id: { $in: visible }, schoolId });
    return kids.map((k) => String(k.classId)).filter(Boolean);
  }

  return [];
}

const isLearner = (role) => role === 'student' || role === 'parent';

/** GET /api/learning/spaces — the classes this person can see, as spaces. */
exports.listSpaces = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const reach = await reachableClassIds(req);
    if (reach && reach.length === 0) return res.json({ spaces: [], note: 'No classes are linked to this account yet.' });

    const where = { schoolId, state: 'Active' };
    if (reach) where.sourceId = { $in: reach };
    let spaces = await LearningSpace.find(where).sort({ displayName: 1 }).limit(200);

    // First time through, a school has classes and no spaces yet. Derive them rather than showing
    // an empty page that looks like a fault.
    if (!spaces.length) {
      await L.syncSpaces(schoolId, { limit: 100, derivedBy: 'first-read' });
      spaces = await LearningSpace.find(where).sort({ displayName: 1 }).limit(200);
    }

    const counts = await Promise.all(spaces.map((s) => Activity.countDocuments({
      spaceId: s._id, state: 'Listed', ...(isLearner(req.user.role) ? { visibleToLearners: true } : {}),
    })));

    res.json({
      spaces: spaces.map((s, i) => ({
        id: s._id, name: s.displayName, subject: s.subjectName, year: s.academicYear,
        sourceType: s.sourceType, sourceId: s.sourceId, activities: counts[i],
      })),
      note: 'A space is the class you already have, seen in one shape. Nothing here is a second copy of it.',
    });
  } catch (e) { sendFailure(res, e); }
};

/** GET /api/learning/spaces/:id — one space, with the class it stands for. */
exports.getSpace = async (req, res) => {
  try {
    const space = await LearningSpace.findOne({ _id: req.params.id, schoolId: req.user.schoolId });
    if (!space) return bad(res, 404, 'That class could not be found.');
    const reach = await reachableClassIds(req);
    if (reach && !reach.includes(String(space.sourceId))) return bad(res, 403, 'That class is not one of yours.');

    const cls = space.sourceType === 'Class' ? await Class.findById(space.sourceId) : null;
    res.json({
      space: {
        id: space._id, name: space.displayName, year: space.academicYear,
        sourceType: space.sourceType, sourceId: space.sourceId, state: space.state,
      },
      source: cls ? { id: cls._id, standard: cls.standard, division: cls.division, capacity: cls.capacity } : null,
      sourceMissing: space.sourceType === 'Class' && !cls,
    });
  } catch (e) { sendFailure(res, e); }
};

/** GET /api/learning/spaces/:id/activities — the work in one space, newest first. */
exports.listActivities = async (req, res) => {
  try {
    const space = await LearningSpace.findOne({ _id: req.params.id, schoolId: req.user.schoolId });
    if (!space) return bad(res, 404, 'That class could not be found.');
    const reach = await reachableClassIds(req);
    if (reach && !reach.includes(String(space.sourceId))) return bad(res, 403, 'That class is not one of yours.');

    // Keep the list in step with the work before showing it, bounded so it cannot run long.
    if (req.query.refresh !== 'no') await L.syncActivities(req.user.schoolId, space, { limit: 100, derivedBy: 'read' });

    const where = { spaceId: space._id, state: 'Listed' };
    if (req.query.type) where.kind = String(req.query.type);
    if (isLearner(req.user.role)) where.visibleToLearners = true;

    const rows = await Activity.find(where).sort({ position: 1, createdAt: -1 }).limit(200);
    res.json({
      spaceId: space._id,
      spaceName: space.displayName,
      activities: rows.map((a) => ({
        id: a._id, kind: a.kind, title: a.title, dueAt: a.dueAt,
        sourceType: a.sourceType, sourceId: a.sourceId,
        visibleToLearners: a.visibleToLearners,
      })),
      note: 'Each piece of work is still kept by the screen that made it. This is a list, not a copy.',
    });
  } catch (e) { sendFailure(res, e); }
};

/** GET /api/learning/activities/:id — one activity, with the record it points at. */
exports.getActivity = async (req, res) => {
  try {
    const a = await Activity.findOne({ _id: req.params.id, schoolId: req.user.schoolId });
    if (!a) return bad(res, 404, 'That piece of work could not be found.');
    const space = await LearningSpace.findById(a.spaceId);
    const reach = await reachableClassIds(req);
    if (space && reach && !reach.includes(String(space.sourceId))) return bad(res, 403, 'That class is not one of yours.');
    if (isLearner(req.user.role) && (!a.visibleToLearners || a.state !== 'Listed')) return bad(res, 403, 'That work has not been shared with learners yet.');

    const source = await L.resolveSource(a);
    res.json({
      activity: { id: a._id, kind: a.kind, title: a.title, dueAt: a.dueAt, sourceType: a.sourceType, sourceId: a.sourceId, spaceId: a.spaceId },
      source: source || null,
      // An orphan is reported, never hidden and never repaired behind somebody's back.
      sourceMissing: !source,
      note: source ? undefined : 'The work this points at is no longer there. Nothing has been changed; somebody should decide what to do about it.',
    });
  } catch (e) { sendFailure(res, e); }
};

/** PATCH /api/learning/activities/:id — only what belongs to the list, never the work itself. */
exports.updateActivity = async (req, res) => {
  try {
    if (!['admin', 'teacher'].includes(req.user.role)) return bad(res, 403, 'Only a teacher or the office can change this list.');
    const a = await Activity.findOne({ _id: req.params.id, schoolId: req.user.schoolId });
    if (!a) return bad(res, 404, 'That piece of work could not be found.');

    const b = req.body || {};
    const patch = {};
    if (b.visibleToLearners !== undefined) patch.visibleToLearners = !!b.visibleToLearners;
    if (b.position !== undefined) {
      const n = Number(b.position);
      if (!Number.isFinite(n)) return bad(res, 400, 'Give a position as a number.');
      patch.position = n;
    }
    if (b.state !== undefined) {
      if (!['Listed', 'Hidden', 'Removed'].includes(b.state)) return bad(res, 400, 'That is not a state this list uses.');
      patch.state = b.state;
    }
    // Anything that belongs to the work is refused by name, so the mistake is obvious.
    for (const owned of ['title', 'dueAt', 'marks', 'questions', 'totalMarks']) {
      if (b[owned] !== undefined) return bad(res, 400, `"${owned}" belongs to the ${a.sourceType.toLowerCase()} itself. Change it there and this list will follow.`);
    }
    if (!Object.keys(patch).length) return bad(res, 400, 'Nothing to change.');

    await Activity.updateOne({ _id: a._id }, { $set: patch });
    res.json({ activity: await Activity.findById(a._id) });
  } catch (e) { sendFailure(res, e); }
};

/** POST /api/learning/sweep — bring spaces and lists up to date. Bounded; safe to run again. */
exports.sweep = async (req, res) => {
  try {
    if (req.user.role !== 'admin') return bad(res, 403, 'Only the office can run this.');
    const result = await L.sweep(req.user.schoolId, { spaces: 25, perSpace: 100 });
    res.json({ ...result, note: 'A slice of the work, done again safely. Run it until nothing changes.' });
  } catch (e) { sendFailure(res, e); }
};

/**
 * GET /api/learning/results/:studentId — one record of what a learner achieved (M04).
 *
 * Assembled from the exam marks, the quiz attempts and the scanned sheets that already hold it, and
 * stored nowhere. A learner and their family see only what has been released; staff see everything
 * with the publication state attached, so a teacher can tell a held-back result from a missing one.
 */
exports.results = async (req, res) => {
  try {
    const { role, userId, schoolId } = req.user;
    const studentId = String(req.params.studentId);

    if (role === 'student' && String(userId) !== studentId) {
      return bad(res, 403, 'You can only see your own results.');
    }

    if (role === 'parent') {
      // The same right that governs marks everywhere else governs them here. A guardian who may see
      // their child but not their marks is told so, rather than shown an empty list that reads as
      // "no results yet".
      const Parent = require('../models/Parent');
      const guardianRights = require('../utils/guardianRights');
      const parent = await Parent.findById(userId);
      const mine = parent && (parent.children || []).some((c) => String(c) === studentId);
      if (!mine) return bad(res, 403, 'That child is not linked to your account.');
      const rightsBy = await guardianRights.resolveForParent(schoolId, parent, [studentId]);
      const r = rightsBy.get(studentId);
      if (!r || !r.rights || !r.rights.viewMarks) {
        return bad(res, 403, 'Your account is not set up to see this child\u2019s marks. The school office can change that.');
      }
    }

    if (role === 'teacher') {
      const reach = await reachableClassIds(req);
      const student = await Student.findOne({ _id: studentId, schoolId });
      if (!student) return bad(res, 404, 'That learner could not be found.');
      if (reach && !reach.includes(String(student.classId))) return bad(res, 403, 'That learner is not in one of your classes.');
    }

    const forLearner = role === 'student' || role === 'parent';
    const results = await G.resultsFor(schoolId, studentId, { forLearner });

    res.json({
      studentId,
      results,
      summary: G.summarise(results),
      note: forLearner
        ? 'Only results the school has released are shown here.'
        : 'Every result, with where it came from and whether it has been released. Nothing here is stored: it is read from the exam, quiz and scan records each time.',
      // Said once, plainly, because it is a real gap rather than an oversight.
      gaps: role === 'student' || role === 'parent' ? undefined
        : ['A paper exam mark has no release step: once entered it is readable by whoever may read it.'],
    });
  } catch (e) { sendFailure(res, e); }
};
