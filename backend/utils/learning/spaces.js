// Deriving learning spaces and activities from the records that already own the work.
//
// Nothing here creates academic data. It reads a Class, a RegSection or a TrCohort and makes sure a
// LearningSpace points at it; it reads Homework, Assessment, TermPaper and OmrBatch and makes sure
// an Activity points at each. Titles and due dates are copied forward so a list can be drawn in one
// query, and they are refreshed, never edited — if the two ever disagree the source is right.
//
// Everything is idempotent and bounded. There are no background workers and a request may not run
// longer than sixty seconds, so a sweep does a slice of the work and can be run again safely.

const mongoose = require('../../lib/pgdoc');
const LearningSpace = require('../../models/LearningSpace');
const Activity = require('../../models/Activity');
const Class = require('../../models/Class');
const Homework = require('../../models/Homework');
const Assessment = require('../../models/Assessment');
const TermPaper = require('../../models/TermPaper');
const OmrBatch = require('../../models/OmrBatch');

const KIND_OF = { Homework: 'homework', Assessment: 'assessment', TermPaper: 'paper', OmrBatch: 'exam', Exam: 'exam' };

const nameOfClass = (c) => [c.standard, c.division].filter(Boolean).join('-') || 'Class';

/** The space for one source record, made if it is not there yet. Safe to call repeatedly. */
async function spaceForClass(cls, { derivedBy = '' } = {}) {
  const key = { schoolId: cls.schoolId, sourceType: 'Class', sourceId: cls._id };
  const patch = {
    displayName: nameOfClass(cls),
    academicYear: cls.academicYear || '',
    campusId: cls.campusId,
    refreshedAt: new Date(),
  };
  const found = await LearningSpace.findOne(key);
  if (found) {
    // refresh the carried-forward copy, which is never the authority
    await LearningSpace.updateOne({ _id: found._id }, { $set: patch });
    return LearningSpace.findById(found._id);
  }
  return LearningSpace.create({ ...key, ...patch, derivedBy, state: 'Active' });
}

/** Make sure every class in a school has a space. Bounded, so it can be swept. */
async function syncSpaces(schoolId, { limit = 200, derivedBy = 'sweep' } = {}) {
  const classes = await Class.find({ schoolId }).limit(limit);
  let made = 0; let refreshed = 0;
  for (const c of classes) {
    const before = await LearningSpace.findOne({ schoolId, sourceType: 'Class', sourceId: c._id });
    await spaceForClass(c, { derivedBy });
    if (before) refreshed += 1; else made += 1;
  }
  return { classes: classes.length, made, refreshed };
}

/** The activity for one source record, made if it is not there yet. */
async function activityFor(space, sourceType, doc, { derivedBy = '' } = {}) {
  const key = { schoolId: space.schoolId, sourceType, sourceId: doc._id };
  const patch = {
    spaceId: space._id,
    kind: KIND_OF[sourceType],
    title: doc.title || '',
    dueAt: doc.dueDate || doc.dueAt || undefined,
    refreshedAt: new Date(),
  };
  const found = await Activity.findOne(key);
  if (found) {
    await Activity.updateOne({ _id: found._id }, { $set: patch });
    return Activity.findById(found._id);
  }
  return Activity.create({ ...key, ...patch, derivedBy, state: 'Listed' });
}

/**
 * Make sure every piece of work belonging to a space is listed in it.
 *
 * Each source is reached by the link it already has: homework and term papers carry a classId,
 * assessments carry a list of classIds. A source with no class cannot be placed in a space and is
 * left alone rather than guessed at — it is reported in the count so the gap is visible.
 */
async function syncActivities(schoolId, space, { limit = 200, derivedBy = 'sweep' } = {}) {
  if (space.sourceType !== 'Class') return { listed: 0, unplaceable: 0 };
  const classId = space.sourceId;
  let listed = 0;

  for (const [Model, type] of [[Homework, 'Homework'], [TermPaper, 'TermPaper']]) {
    const docs = await Model.find({ schoolId, classId }).limit(limit);
    for (const d of docs) { await activityFor(space, type, d, { derivedBy }); listed += 1; }
  }

  const quizzes = await Assessment.find({ schoolId, classIds: classId }).limit(limit);
  for (const d of quizzes) { await activityFor(space, 'Assessment', d, { derivedBy }); listed += 1; }

  // A scanned exam batch has no class of its own, so it is not placed here. Counting it keeps the
  // gap honest rather than inventing a link.
  const unplaceable = await OmrBatch.countDocuments({ schoolId });

  return { listed, unplaceable };
}

/** One bounded pass over a school: spaces first, then the work inside them. */
async function sweep(schoolId, { spaces = 25, perSpace = 100 } = {}) {
  const s = await syncSpaces(schoolId, { limit: spaces });
  const all = await LearningSpace.find({ schoolId, state: 'Active' }).limit(spaces);
  let listed = 0;
  for (const sp of all) {
    const r = await syncActivities(schoolId, sp, { limit: perSpace });
    listed += r.listed;
  }
  return { ...s, spaces: all.length, activities: listed };
}

/**
 * Is an activity's source still there? An orphan is never repaired silently: the list says the work
 * is gone, because that is true, and somebody decides what to do about it.
 */
const SOURCE_MODEL = { Homework, Assessment, TermPaper, OmrBatch };
async function resolveSource(activity) {
  const Model = SOURCE_MODEL[activity.sourceType];
  if (!Model) return null;
  return Model.findById(activity.sourceId);
}

module.exports = { spaceForClass, syncSpaces, activityFor, syncActivities, sweep, resolveSource, nameOfClass, KIND_OF };
