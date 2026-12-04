// One record of what a learner achieved, assembled from the places that already hold it (M04).
//
// A learner's results live in three different shapes today: a Marks row from a paper exam, an
// AssessAttempt from an online quiz, and an OmrScan from a scanned answer sheet. Each has its own
// screen, so nobody — not a teacher, not a family, not the learner — has ever seen one list.
//
// This builds that list and stores nothing. The specification's rule is that there must be a single
// grade authority and no second gradebook; the surest way to honour it is to have no store at all,
// so a result here cannot drift from the record it came from, cannot be edited behind that record's
// back, and cannot survive its deletion.
//
// Where a source has no publication gate, that is reported rather than invented. Pretending a mark
// is held back when nothing holds it back would be worse than saying so.

const Marks = require('../../models/Marks');
const Exam = require('../../models/Exam');
const Assessment = require('../../models/Assessment');
const AssessAttempt = require('../../models/AssessAttempt');
const OmrScan = require('../../models/OmrScan');
const OmrBatch = require('../../models/OmrBatch');
const Subject = require('../../models/Subject');

const pct = (got, max) => (Number.isFinite(got) && Number.isFinite(max) && max > 0 ? Math.round((got / max) * 1000) / 10 : null);

/**
 * Everything one learner has been graded on.
 *
 * `forLearner` decides whether a result a learner must not see yet is left out. Staff see
 * everything with its publication state attached, which is the difference between a teacher's view
 * and a family's and is enforced here rather than in a screen.
 */
async function resultsFor(schoolId, studentId, { forLearner = false } = {}) {
  const out = [];

  /* ── paper exams ─────────────────────────────────────────────────────────────────────────── */
  const marks = await Marks.find({ schoolId, studentId }).limit(400);
  const examIds = [...new Set(marks.map((m) => String(m.examId)).filter(Boolean))];
  const exams = new Map((await Exam.find({ _id: { $in: examIds } })).map((e) => [String(e._id), e]));
  const subjectIds = [...new Set(marks.map((m) => String(m.subjectId)).filter(Boolean))];
  const subjects = new Map((await Subject.find({ _id: { $in: subjectIds } })).map((s) => [String(s._id), s]));

  for (const m of marks) {
    const exam = exams.get(String(m.examId));
    const subject = subjects.get(String(m.subjectId));
    out.push({
      source: 'Marks',
      sourceId: m._id,
      of: exam ? exam.name : 'Exam',
      ofId: m.examId,
      subject: subject ? subject.name : '',
      got: m.marks,
      max: m.outOfMarks,
      percent: pct(m.marks, m.outOfMarks),
      passed: m.passStatus === undefined ? null : !!m.passStatus,
      at: m.updatedAt || m.createdAt,
      // A paper exam mark has no release step anywhere in the product: once entered it is readable
      // by whoever may read it. Said plainly rather than dressed up as published.
      published: true,
      gate: 'none',
      enteredBy: m.enteredBy,
    });
  }

  /* ── online quizzes ──────────────────────────────────────────────────────────────────────── */
  const attempts = await AssessAttempt.find({ schoolId, studentId }).limit(400);
  const assessIds = [...new Set(attempts.map((a) => String(a.assessmentId)).filter(Boolean))];
  const assessments = new Map((await Assessment.find({ _id: { $in: assessIds } })).map((a) => [String(a._id), a]));

  for (const a of attempts) {
    const quiz = assessments.get(String(a.assessmentId));
    const released = !!(quiz && quiz.release && quiz.release.state === 'Released');
    // A result only exists once the attempt is finished. An attempt in progress is not a grade.
    const finished = ['submitted', 'marked', 'Submitted', 'Marked', 'done'].includes(String(a.state || a.status));
    if (forLearner && !(released && finished)) continue;
    out.push({
      source: 'AssessAttempt',
      sourceId: a._id,
      of: quiz ? quiz.title : 'Quiz',
      ofId: a.assessmentId,
      subject: quiz && subjects.get(String(quiz.subjectId)) ? subjects.get(String(quiz.subjectId)).name : '',
      got: a.total,
      max: a.max,
      percent: a.pct !== undefined && a.pct !== null ? a.pct : pct(a.total, a.max),
      passed: a.passed === undefined ? null : !!a.passed,
      at: a.updatedAt || a.createdAt,
      published: released && finished,
      gate: 'release',
      resultVersion: a.resultVersion,
      state: a.state || a.status,
    });
  }

  /* ── scanned answer sheets ───────────────────────────────────────────────────────────────── */
  const scans = await OmrScan.find({ schoolId, 'candidate.studentId': studentId }).limit(400);
  const batchIds = [...new Set(scans.map((s) => String(s.batchId)).filter(Boolean))];
  const batches = new Map((await OmrBatch.find({ _id: { $in: batchIds } })).map((b) => [String(b._id), b]));

  for (const s of scans) {
    const batch = batches.get(String(s.batchId));
    // A sheet still waiting for a person to look at it is not a result.
    const settled = ['resolved', 'accepted', 'published', 'done'].includes(String(s.status || '').toLowerCase()) || s.resolved === true;
    if (forLearner && !settled) continue;
    const g = s.grade || {};
    out.push({
      source: 'OmrScan',
      sourceId: s._id,
      of: batch ? batch.title : 'Scanned paper',
      ofId: s.batchId,
      subject: '',
      got: g.raw,
      max: g.max,
      percent: g.pct !== undefined && g.pct !== null ? g.pct : pct(g.raw, g.max),
      passed: null,
      at: s.updatedAt || s.createdAt,
      published: settled,
      gate: 'review',
      reviewCount: s.reviewCount,
      status: s.status,
    });
  }

  out.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  return out;
}

/** A short summary of the list, which is all most screens need. */
function summarise(results) {
  const counted = results.filter((r) => Number.isFinite(r.percent));
  const average = counted.length
    ? Math.round((counted.reduce((a, r) => a + r.percent, 0) / counted.length) * 10) / 10
    : null;
  return {
    total: results.length,
    published: results.filter((r) => r.published).length,
    waiting: results.filter((r) => !r.published).length,
    average,
    bySource: results.reduce((acc, r) => { acc[r.source] = (acc[r.source] || 0) + 1; return acc; }, {}),
  };
}

module.exports = { resultsFor, summarise, pct };
