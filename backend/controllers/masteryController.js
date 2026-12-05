// Mastery, spaced review, pathways and portfolios (M10).
//
// Built on M03's outcomes, which is why it could not come earlier. Four rules are enforced here
// rather than left to whoever calls:
//
//   · a diagnostic never counts towards mastery or a grade;
//   · mastery needs the evidence the school asked for, not one good answer;
//   · a corrected mark recomputes rather than being patched, because evidence is append-only;
//   · a portfolio is private until the learner widens it, and every widening has an end date.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const MasterySetting = require('../models/MasterySetting');
const LearnEvidence = require('../models/LearnEvidence');
const ReviewCard = require('../models/ReviewCard');
const Pathway = require('../models/Pathway');
const PathwayProgress = require('../models/PathwayProgress');
const Portfolio = require('../models/Portfolio');
const PortfolioEntry = require('../models/PortfolioEntry');
const CurOutcome = require('../models/CurOutcome');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const StoredFile = require('../models/StoredFile');
const M = require('../utils/mastery/engine');
const PW = require('../utils/mastery/pathways');
const PF = require('../utils/mastery/portfolios');
const SD = require('../utils/schoolDay');

const bad = (res, code, message, extra) => res.status(code).json({ message, ...(extra || {}) });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Learners this person may look at: their own classes, their own child, or themselves. */
async function reachableStudentIds(req) {
  const { role, userId, schoolId } = req.user;
  if (role === 'admin') return null;
  if (role === 'student') return [sid(userId)];
  if (role === 'teacher') {
    const t = await Teacher.findById(userId);
    if (!t) return [];
    const classes = new Set();
    (t.classIds || []).forEach((c) => classes.add(sid(c)));
    (t.subjectClassAssignments || []).forEach((a) => a && a.classId && classes.add(sid(a.classId)));
    if (t.classTeacherOf) classes.add(sid(t.classTeacherOf));
    const kids = await Student.find({ schoolId, classId: { $in: [...classes] } });
    return kids.map((k) => sid(k._id));
  }
  if (role === 'parent') {
    const Parent = require('../models/Parent');
    const p = await Parent.findById(userId);
    return (p?.children || []).map(sid);
  }
  return [];
}

// Whether this person may look at this learner.
//
// The school check is first and is not optional. `reachableStudentIds` returns null for an
// administrator, meaning "everyone in my school" — and an earlier version took that to mean
// everyone, full stop, so an administrator of one school could record evidence against a learner
// of another by id. A cross-tenant suite caught it; a per-feature test never would, because it
// only ever uses ids it created itself.
const maySee = async (req, studentId) => {
  if (!studentId) return false;
  const student = await Student.findById(studentId);
  if (!student || sid(student.schoolId) !== sid(req.user.schoolId)) return false;
  const allowed = await reachableStudentIds(req);
  return allowed === null || allowed.includes(sid(studentId));
};

exports.meta = async (req, res) => {
  try {
    res.json({
      purposes: LearnEvidence.PURPOSES,
      states: ['no-evidence', 'struggling', 'working', 'promising', 'mastered', 'stale'],
      confidence: ['none', 'thin', 'fair', 'good'],
      pathwayKinds: ['core', 'remediation', 'challenge', 'skills'],
      privacyLabels: ['work', 'shows-face', 'shows-voice', 'shows-others'],
      defaults: M.DEFAULTS,
      retentionDays: PF.RETENTION_DAYS,
      notes: {
        diagnostics: 'A diagnostic never counts towards mastery or a grade. If it did, learners would learn to under-perform on it and the diagnosis would stop telling anybody the truth.',
        confidence: 'Confidence says how much evidence there is, not how likely mastery is. One correct answer and six over three weeks are not the same claim.',
        overrides: 'A teacher can move a learner past the rule. It is recorded with what the rule would have done, and it can be undone.',
        portfolios: 'A portfolio is private until the learner widens it, and a shared link always has an end date.',
      },
    });
  } catch (e) { sendFailure(res, e); }
};

// ── what the school counts as mastery ───────────────────────────────────────

exports.settings = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json({ rules: await MasterySetting.find({ schoolId }), inForce: await M.settingFor(schoolId) });
  } catch (e) { sendFailure(res, e); }
};

exports.saveSetting = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const scope = ['school', 'subject', 'grade'].includes(b.scope) ? b.scope : 'school';
    if (scope === 'subject' && !clean(b.subject)) return bad(res, 400, 'Which subject?');
    if (scope === 'grade' && !clean(b.grade)) return bad(res, 400, 'Which grade?');
    const q = { schoolId, scope, subject: scope === 'subject' ? clean(b.subject, 60) : '', grade: scope === 'grade' ? clean(b.grade, 12) : '' };
    let row = await MasterySetting.findOne(q);
    if (!row) row = new MasterySetting(q);
    if (b.thresholdPercent !== undefined) row.thresholdPercent = Math.max(1, Math.min(100, num(b.thresholdPercent)));
    if (b.minAttempts !== undefined) row.minAttempts = Math.max(1, Math.min(50, num(b.minAttempts)));
    if (b.minDays !== undefined) row.minDays = Math.max(1, Math.min(30, num(b.minDays)));
    if (b.staleAfterDays !== undefined) row.staleAfterDays = Math.max(0, Math.min(1095, num(b.staleAfterDays)));
    // Offered and refused in one place, so a school that tries sees why rather than wondering.
    if (b.diagnosticsCount === true) {
      return bad(res, 400, 'A diagnostic cannot be made to count. Its whole purpose is to find out what a learner does not know, and once it affects a grade they learn to under-perform on it.');
    }
    row.setByName = req.actorName || '';
    await row.save();
    res.json(row);
  } catch (e) { sendFailure(res, e); }
};

// ── evidence ────────────────────────────────────────────────────────────────

exports.record = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    if (!b.studentId || !b.outcomeId) return bad(res, 400, 'Which learner, and which outcome?');
    if (!LearnEvidence.PURPOSES.includes(b.purpose)) return bad(res, 400, `Why was the learner answering? One of: ${LearnEvidence.PURPOSES.join(', ')}.`);
    if (!await maySee(req, b.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const outcome = await CurOutcome.findById(b.outcomeId);
    if (!outcome) return bad(res, 404, 'No such outcome.');
    const sourceType = clean(b.sourceType, 20);
    if (!['Assessment', 'Homework', 'Marks', 'OmrScan', 'Practice', 'Observation'].includes(sourceType)) {
      return bad(res, 400, 'Where did this come from?');
    }
    const outOf = num(b.outOf);
    const scored = num(b.scored);
    if (outOf && scored > outOf) return bad(res, 400, `A score of ${scored} out of ${outOf} is not possible.`);

    const row = await LearnEvidence.create({
      schoolId, studentId: b.studentId, outcomeId: outcome._id,
      purpose: b.purpose, sourceType, sourceId: b.sourceId || null, activityId: b.activityId || null,
      onDate: isDay(b.onDate) ? b.onDate : today,
      scored, outOf, correct: outOf ? scored >= outOf * 0.5 : !!b.correct,
      recordedByName: req.actorName || '',
    });

    // A card is made the first time an outcome is practised, so the review queue fills itself
    // rather than needing a separate set-up step nobody does.
    if (b.purpose === 'practice' || b.purpose === 'formative') {
      const existing = await ReviewCard.findOne({ schoolId, studentId: b.studentId, outcomeId: outcome._id });
      if (!existing) {
        await ReviewCard.create({
          schoolId, studentId: b.studentId, outcomeId: outcome._id,
          prompt: outcome.statement, dueOn: M.dayAdd(row.onDate, 1), intervalDays: 1,
          lastReason: 'Made when this outcome was first practised.',
        });
      }
    }
    res.status(201).json({
      evidence: row,
      counted: b.purpose !== 'diagnostic',
      note: b.purpose === 'diagnostic' ? 'Recorded as a diagnostic, so it shows where the gaps are and counts towards nothing.' : '',
    });
  } catch (e) { sendFailure(res, e); }
};

// A correction supersedes rather than edits, and mastery recomputes from the rows.
exports.correct = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const old = await LearnEvidence.findById(req.params.id);
    if (!old || sid(old.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such evidence.');
    if (old.supersededBy) return bad(res, 400, 'This has already been corrected. Correct the current row.');
    const b = req.body || {};
    const reason = clean(b.reason, 500);
    if (!reason) return bad(res, 400, 'Say what was wrong with it. The old row is kept either way.');
    const outOf = b.outOf !== undefined ? num(b.outOf) : old.outOf;
    const scored = b.scored !== undefined ? num(b.scored) : old.scored;
    if (outOf && scored > outOf) return bad(res, 400, `A score of ${scored} out of ${outOf} is not possible.`);

    let next;
    await mongoose.withTransaction(async () => {
      next = await LearnEvidence.create({
        schoolId, studentId: old.studentId, outcomeId: old.outcomeId,
        purpose: old.purpose, sourceType: old.sourceType, sourceId: old.sourceId, activityId: old.activityId,
        onDate: old.onDate, scored, outOf, correct: outOf ? scored >= outOf * 0.5 : !!b.correct,
        supersedes: old._id, correctionReason: reason, recordedByName: req.actorName || '',
      });
      old.supersededBy = next._id;
      await old.save();
    });

    const today = await SD.today(schoolId);
    const after = await M.forStudent(schoolId, old.studentId, { todayKey: today });
    const outcome = after.outcomes.find((o) => sid(o.outcomeId) === sid(old.outcomeId));
    res.json({
      corrected: next,
      kept: { _id: old._id, scored: old.scored, outOf: old.outOf },
      // The point of append-only evidence: the figure is right again immediately, with no stored
      // number left behind to go stale.
      nowSays: outcome || null,
      note: 'The old row is kept and marked as superseded. Mastery is worked out from the rows each time, so it is already right.',
    });
  } catch (e) { sendFailure(res, e); }
};

exports.forStudent = async (req, res) => {
  try {
    const { schoolId } = req.user;
    if (!await maySee(req, req.params.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const today = await SD.today(schoolId);
    const out = await M.forStudent(schoolId, req.params.studentId, {
      todayKey: today, subject: clean(req.query.subject, 60), grade: clean(req.query.grade, 12),
    });
    const ids = out.outcomes.map((o) => o.outcomeId);
    const outcomes = ids.length ? await CurOutcome.find({ _id: { $in: ids } }) : [];
    const byId = new Map(outcomes.map((o) => [sid(o._id), o]));
    res.json({
      ...out,
      outcomes: out.outcomes.map((o) => ({
        ...o,
        code: byId.get(o.outcomeId)?.code || '',
        statement: byId.get(o.outcomeId)?.statement || '',
      })),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.diagnostic = async (req, res) => {
  try {
    const { schoolId } = req.user;
    if (!await maySee(req, req.params.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const out = await M.gapsFromDiagnostic(schoolId, req.params.studentId, { since: isDay(req.query.since) ? req.query.since : '' });
    const ids = out.outcomes.map((o) => o.outcomeId);
    const outcomes = ids.length ? await CurOutcome.find({ _id: { $in: ids } }) : [];
    const byId = new Map(outcomes.map((o) => [sid(o._id), o]));
    res.json({
      ...out,
      outcomes: out.outcomes.map((o) => ({ ...o, code: byId.get(o.outcomeId)?.code || '', statement: byId.get(o.outcomeId)?.statement || '' })),
    });
  } catch (e) { sendFailure(res, e); }
};

// ── spaced review ───────────────────────────────────────────────────────────

exports.due = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const studentId = req.params.studentId || (role === 'student' ? userId : null);
    if (!studentId) return bad(res, 400, 'Which learner?');
    if (!await maySee(req, studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const today = await SD.today(schoolId);
    res.json(await M.dueFor(schoolId, studentId, today, { limit: Math.min(50, num(req.query.limit) || 20) }));
  } catch (e) { sendFailure(res, e); }
};

exports.answer = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const card = await ReviewCard.findById(req.params.id);
    if (!card || sid(card.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such card.');
    if (!await maySee(req, card.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    if (req.body?.right === undefined) return bad(res, 400, 'Was it right or wrong?');
    const today = await SD.today(schoolId);
    const next = M.schedule(card, !!req.body.right, today);

    await mongoose.withTransaction(async () => {
      Object.assign(card, {
        intervalDays: next.intervalDays, ease: next.ease, streak: next.streak, lapses: next.lapses,
        dueOn: next.dueOn, lastReason: next.reason, lastSeenOn: today, seen: (card.seen || 0) + 1,
      });
      await card.save();
      // Practice is evidence, so it feeds mastery like anything else that is not a diagnostic.
      await LearnEvidence.create({
        schoolId, studentId: card.studentId, outcomeId: card.outcomeId,
        purpose: 'practice', sourceType: 'Practice', onDate: today,
        scored: req.body.right ? 1 : 0, outOf: 1, correct: !!req.body.right,
        recordedByName: req.actorName || '',
      });
    });
    res.json({ card, why: next.reason });
  } catch (e) { sendFailure(res, e); }
};

// ── pathways ────────────────────────────────────────────────────────────────

exports.pathways = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.kind) q.kind = clean(req.query.kind, 20);
    if (req.query.state) q.state = clean(req.query.state, 20);
    res.json(await Pathway.find(q));
  } catch (e) { sendFailure(res, e); }
};

exports.savePathway = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && !clean(b.title)) return bad(res, 400, 'A pathway needs a title.');
    const p = id ? await Pathway.findById(id) : new Pathway({ schoolId, title: clean(b.title), createdByName: req.actorName || '' });
    if (id && (!p || sid(p.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such pathway.');
    if (p.state === 'Published' && b.state !== 'Retired') {
      return bad(res, 403, 'This pathway is published and learners are on it. Retire it and publish a new one rather than changing the route under them.');
    }
    for (const f of ['title', 'titleUr', 'subject']) if (b[f] !== undefined) p[f] = clean(b[f], 200);
    if (b.description !== undefined) p.description = clean(b.description, 4000);
    if (b.kind !== undefined && ['core', 'remediation', 'challenge', 'skills'].includes(b.kind)) p.kind = b.kind;
    if (b.frameworkId !== undefined) p.frameworkId = b.frameworkId || null;
    if (Array.isArray(b.grades)) p.grades = b.grades.map((g) => clean(g, 12)).filter(Boolean).slice(0, 20);
    if (Array.isArray(b.steps)) {
      const keys = new Set();
      p.steps = b.steps.slice(0, 60).map((s, i) => {
        const key = clean(s?.key, 40) || `step-${i + 1}`;
        if (keys.has(key)) throw Object.assign(new Error(`Two steps are both called "${key}". A route cannot branch to a name that means two things.`), { status: 400 });
        keys.add(key);
        return {
          key,
          outcomeId: s?.outcomeId || null,
          title: clean(s?.title, 200),
          contentIds: Array.isArray(s?.contentIds) ? s.contentIds.slice(0, 20) : [],
          next: (Array.isArray(s?.next) ? s.next : []).slice(0, 8).map((n) => ({
            when: ['mastered', 'below', 'at-or-above', 'always'].includes(n?.when) ? n.when : 'always',
            percent: Math.max(0, Math.min(100, num(n?.percent))),
            goTo: clean(n?.goTo, 40),
            pathwayId: n?.pathwayId || null,
            needsTeacher: !!n?.needsTeacher,
            note: clean(n?.note, 300),
          })),
          optional: !!s?.optional,
          minutes: num(s?.minutes),
        };
      });
      // A route that loops cannot be walked, and one that branches to a step that does not exist
      // leaves a learner stranded mid-term. Both are refused here rather than discovered then.
      const dangling = PW.danglingIn(p);
      if (dangling.length) {
        return bad(res, 400, `Step "${dangling[0].from}" branches to "${dangling[0].goTo}", which is not a step on this pathway.`);
      }
      const cycles = PW.cyclesIn(p);
      if (cycles.length) {
        return bad(res, 400, `These steps loop: ${cycles[0].join(' → ')}. A learner following the rules would never leave it.`);
      }
    }
    await p.save();
    res.status(id ? 200 : 201).json(p);
  } catch (e) { sendFailure(res, e); }
};

exports.publishPathway = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const p = await Pathway.findById(req.params.id);
    if (!p || sid(p.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such pathway.');
    if (p.state !== 'Draft') return bad(res, 400, 'Only a draft can be published.');
    if (!(p.steps || []).length) return bad(res, 400, 'A pathway with no steps leads nowhere.');
    const untied = (p.steps || []).filter((s) => !s.outcomeId && (s.next || []).some((n) => n.when !== 'always'));
    if (untied.length) {
      return bad(res, 400, `Step "${untied[0].key}" branches on performance but is not tied to an outcome, so there is nothing to measure. Tie it to an outcome or make its route unconditional.`);
    }
    p.state = 'Published';
    p.publishedOn = await SD.today(schoolId);
    await p.save();
    res.json(p);
  } catch (e) { sendFailure(res, e); }
};

exports.position = async (req, res) => {
  try {
    const { schoolId } = req.user;
    if (!await maySee(req, req.params.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const today = await SD.today(schoolId);
    const out = await PW.positionFor(schoolId, req.params.pathwayId, req.params.studentId, today);
    if (!out) return bad(res, 404, 'No such pathway.');
    res.json(out);
  } catch (e) { sendFailure(res, e); }
};

// Moving a learner on by the rule. Deterministic, and the rule that decided comes back with it.
exports.advance = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const { pathwayId, studentId } = req.params;
    if (!await maySee(req, studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const pathway = await Pathway.findById(pathwayId);
    if (!pathway || sid(pathway.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such pathway.');
    if (pathway.state !== 'Published') return bad(res, 400, 'This pathway is not published yet.');

    let progress = await PathwayProgress.findOne({ schoolId, pathwayId, studentId });
    if (!progress) {
      progress = await PathwayProgress.create({
        schoolId, pathwayId, studentId,
        currentKey: pathway.steps[0]?.key || '', done: [], startedOn: today,
      });
    }
    const here = PW.stepOf(pathway, progress.currentKey);
    const mast = await M.forStudent(schoolId, studentId, { todayKey: today, subject: pathway.subject });
    const forStep = here && here.outcomeId
      ? mast.outcomes.find((o) => sid(o.outcomeId) === sid(here.outcomeId)) || { state: 'no-evidence', percent: null, why: 'Nothing recorded yet.' }
      : { state: 'no-evidence', percent: null, why: 'This step is not tied to an outcome.' };

    const d = PW.decide(pathway, here, forStep);
    if (!d.goTo && !d.pathwayId) {
      return res.json({ moved: false, currentKey: progress.currentKey, decision: d, mastery: forStep });
    }
    // A remediation route a learner is put on without a teacher agreeing is a label applied to a
    // child by a computer. So the move waits.
    if (d.needsTeacher && !progress.remediationApprovedAt) {
      return res.json({
        moved: false, currentKey: progress.currentKey, decision: d, mastery: forStep,
        waitingFor: 'teacher',
        note: 'The rule points at a route that needs a teacher to agree first. Nothing has been changed.',
      });
    }
    progress.done = [...new Set([...(progress.done || []), progress.currentKey])];
    progress.currentKey = d.goTo || progress.currentKey;
    progress.lastMovedOn = today;
    if (!PW.stepOf(pathway, progress.currentKey)) progress.state = 'Completed';
    await progress.save();
    res.json({ moved: true, currentKey: progress.currentKey, decision: d, mastery: forStep, state: progress.state });
  } catch (e) { sendFailure(res, e); }
};

// A teacher moving a learner against the rule. Recorded with what the rule would have done.
exports.override = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const today = await SD.today(schoolId);
    const { pathwayId, studentId } = req.params;
    const b = req.body || {};
    if (!await maySee(req, studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const pathway = await Pathway.findById(pathwayId);
    if (!pathway || sid(pathway.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such pathway.');
    const toKey = clean(b.toKey, 40);
    if (!toKey) return bad(res, 400, 'Which step are they being moved to?');
    if (!PW.stepOf(pathway, toKey)) return bad(res, 400, `There is no step called "${toKey}" on this pathway.`);
    const reason = clean(b.reason, 1000);
    if (!reason) return bad(res, 400, 'Say why. An override with no reason is indistinguishable from a mistake.');

    let progress = await PathwayProgress.findOne({ schoolId, pathwayId, studentId });
    if (!progress) {
      progress = await PathwayProgress.create({ schoolId, pathwayId, studentId, currentKey: pathway.steps[0]?.key || '', startedOn: today });
    }
    const here = PW.stepOf(pathway, progress.currentKey);
    const mast = await M.forStudent(schoolId, studentId, { todayKey: today, subject: pathway.subject });
    const forStep = here && here.outcomeId
      ? mast.outcomes.find((o) => sid(o.outcomeId) === sid(here.outcomeId)) || { state: 'no-evidence', percent: null }
      : { state: 'no-evidence', percent: null };
    const wouldHave = PW.decide(pathway, here, forStep);

    progress.overrides = [...(progress.overrides || []), {
      at: new Date(), byId: userId, byName: req.actorName || '',
      fromKey: progress.currentKey, toKey,
      ruleWouldHave: wouldHave.goTo ? `${wouldHave.goTo} (${wouldHave.rule})` : `nothing (${wouldHave.rule})`,
      reason, reversed: false,
    }];
    progress.currentKey = toKey;
    progress.lastMovedOn = today;
    await progress.save();
    res.json({
      currentKey: progress.currentKey,
      ruleWouldHave: wouldHave,
      overrides: progress.overrides.length,
      note: 'Recorded with what the rule would have done. It can be undone.',
    });
  } catch (e) { sendFailure(res, e); }
};

exports.reverseOverride = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const { pathwayId, studentId } = req.params;
    if (!await maySee(req, studentId)) return bad(res, 403, 'That learner is not one of yours.');
    const progress = await PathwayProgress.findOne({ schoolId, pathwayId, studentId });
    if (!progress) return bad(res, 404, 'This learner is not on that pathway.');
    const live = [...(progress.overrides || [])].reverse().find((o) => !o.reversed);
    if (!live) return bad(res, 400, 'There is no override to undo.');
    // Reversing is another entry, not a deletion: the record of what happened survives.
    const idx = progress.overrides.findIndex((o) => o === live || (sid(o.at) === sid(live.at) && o.toKey === live.toKey));
    progress.overrides[idx] = {
      ...(live.toObject ? live.toObject() : live),
      reversed: true, reversedAt: new Date(), reversedByName: req.actorName || '',
    };
    progress.currentKey = live.fromKey;
    await progress.save();
    res.json({ currentKey: progress.currentKey, note: 'Put back where the learner was. The override is kept, marked as reversed.' });
  } catch (e) { sendFailure(res, e); }
};

exports.approveRemediation = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const { pathwayId, studentId } = req.params;
    if (!await maySee(req, studentId)) return bad(res, 403, 'That learner is not one of yours.');
    let progress = await PathwayProgress.findOne({ schoolId, pathwayId, studentId });
    if (!progress) return bad(res, 404, 'This learner is not on that pathway.');
    progress.remediationApprovedBy = req.actorName || '';
    progress.remediationApprovedAt = new Date();
    await progress.save();
    res.json({ approved: true, by: progress.remediationApprovedBy });
  } catch (e) { sendFailure(res, e); }
};

// ── portfolios ──────────────────────────────────────────────────────────────

exports.portfolio = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const today = await SD.today(schoolId);
    const shareToken = clean(req.query.share, 80);
    const pf = await Portfolio.findOne({ schoolId, studentId: req.params.studentId });
    if (!pf) return bad(res, 404, 'There is no portfolio for that learner.');
    // A share link is checked on its own terms; otherwise the usual reach applies.
    if (!shareToken && !await maySee(req, pf.studentId) && role !== 'admin') {
      return bad(res, 403, 'That learner is not one of yours.');
    }
    const can = PF.mayView(pf, { role, userId, todayKey: today, shareToken });
    if (!can.ok) return bad(res, 403, can.why);

    const entries = await PortfolioEntry.find({ schoolId, portfolioId: pf._id });
    const shaped = entries.map((e) => PF.entryFor(e, can.as)).filter(Boolean);
    if (can.as === 'link' && can.share) {
      can.share.views = (can.share.views || 0) + 1;
      await pf.save();
    }
    res.json({
      as: can.as,
      portfolio: {
        _id: pf._id, studentName: pf.studentName, title: pf.title, about: pf.about, kind: pf.kind,
        visibleTo: pf.visibleTo, state: pf.state,
        // Only the owner and an administrator see the link list; a guardian seeing every link
        // somebody was given is a different disclosure.
        shares: ['owner', 'admin'].includes(can.as) ? (pf.shares || []).map((s) => ({
          label: s.label, expiresOn: s.expiresOn, createdOn: s.createdOn, revokedAt: s.revokedAt, views: s.views, token: s.token,
        })) : undefined,
        guardianWindow: ['owner', 'admin'].includes(can.as) ? pf.guardianWindow : undefined,
        deletionDueOn: pf.deletionDueOn || '',
      },
      entries: shaped,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.savePortfolio = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const b = req.body || {};
    const student = await Student.findById(req.params.studentId);
    if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
    // The learner owns it. A teacher can set one up, but cannot widen who sees it.
    const isOwner = role === 'student' && sid(userId) === sid(student._id);
    if (!isOwner && role !== 'admin' && !await maySee(req, student._id)) return bad(res, 403, 'That learner is not one of yours.');

    let pf = await Portfolio.findOne({ schoolId, studentId: student._id });
    if (!pf) pf = new Portfolio({ schoolId, studentId: student._id, studentName: student.fullName || student.name || '' });
    if (b.title !== undefined) pf.title = clean(b.title, 200);
    if (b.about !== undefined) pf.about = clean(b.about, 4000);
    if (b.kind !== undefined && ['general', 'capstone', 'internship', 'skills'].includes(b.kind)) pf.kind = b.kind;
    if (b.visibleTo !== undefined) {
      if (!['owner', 'teachers', 'guardians', 'school', 'link'].includes(b.visibleTo)) return bad(res, 400, 'That is not a setting a portfolio has.');
      // Only the learner widens it. Staff deciding who sees a child's reflective writing is the
      // thing this setting exists to prevent.
      if (!isOwner && role !== 'admin') {
        return bad(res, 403, 'Only the learner can change who sees their portfolio.');
      }
      pf.visibleTo = b.visibleTo;
    }
    if (b.guardianWindow !== undefined) {
      if (!isOwner && role !== 'admin') return bad(res, 403, 'Only the learner can change when their family can see this.');
      pf.guardianWindow = {
        from: isDay(b.guardianWindow?.from) ? b.guardianWindow.from : '',
        to: isDay(b.guardianWindow?.to) ? b.guardianWindow.to : '',
        note: clean(b.guardianWindow?.note, 500),
      };
    }
    await pf.save();
    res.json(pf);
  } catch (e) { sendFailure(res, e); }
};

exports.saveEntry = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    const pf = await Portfolio.findOne({ schoolId, studentId: req.params.studentId });
    if (!pf) return bad(res, 404, 'There is no portfolio for that learner.');
    const isOwner = role === 'student' && sid(userId) === sid(pf.studentId);
    if (!isOwner && role !== 'admin') return bad(res, 403, 'A portfolio entry is the learner’s to write.');

    const id = req.params.entryId;
    const e = id ? await PortfolioEntry.findById(id) : new PortfolioEntry({
      schoolId, portfolioId: pf._id, studentId: pf.studentId, title: clean(b.title, 200),
    });
    if (id && (!e || sid(e.schoolId) !== sid(schoolId) || sid(e.portfolioId) !== sid(pf._id))) return bad(res, 404, 'No such entry.');
    if (b.title !== undefined) e.title = clean(b.title, 200);
    if (!clean(e.title)) return bad(res, 400, 'An entry needs a title.');
    for (const f of ['body', 'reflection', 'sourcesNote']) if (b[f] !== undefined) e[f] = clean(b[f], 20000);
    if (Array.isArray(b.outcomeIds)) e.outcomeIds = b.outcomeIds.slice(0, 40);
    if (Array.isArray(b.skills)) e.skills = b.skills.map((s) => clean(s, 60)).filter(Boolean).slice(0, 20);
    if (b.activityId !== undefined) e.activityId = b.activityId || null;
    if (b.declaredOwn !== undefined) e.declaredOwn = !!b.declaredOwn;

    if (Array.isArray(b.attachments)) {
      const shaped = [];
      for (const a of b.attachments.slice(0, 20)) {
        if (!a?.storedFileId) continue;
        const f = await StoredFile.findById(a.storedFileId);
        if (!f || sid(f.schoolId) !== sid(schoolId)) return bad(res, 404, 'One of those files does not exist.');
        const privacy = ['work', 'shows-face', 'shows-voice', 'shows-others'].includes(a.privacy) ? a.privacy : 'work';
        // An image with no alt text in a portfolio somebody will share is work nobody using a
        // screen reader can read. Asked for at the point of adding, while they still know what it is.
        if (String(f.mimeType || '').startsWith('image/') && !clean(a.altText)) {
          return bad(res, 400, `"${f.originalName || 'That image'}" needs a short description, so somebody using a screen reader knows what it shows.`);
        }
        shaped.push({
          storedFileId: f._id, name: f.originalName || clean(a.name, 200),
          mimeType: f.mimeType || '', sizeBytes: f.size || 0, privacy, altText: clean(a.altText, 500),
        });
      }
      e.attachments = shaped;
    }

    if (b.state !== undefined) {
      if (!['Draft', 'Published'].includes(b.state)) return bad(res, 400, 'An entry is a draft or published.');
      if (b.state === 'Published') {
        // Whose work it is has to be stated before it goes anywhere. A portfolio is what a learner
        // shows a university, and somebody else's work in it follows a person.
        if (!e.declaredOwn) {
          return bad(res, 400, 'Say whose work this is before publishing it. A portfolio is what a learner shows a university or an employer.', { code: 'NEEDS_DECLARATION' });
        }
        e.publishedOn = today;
      }
      e.state = b.state;
    }
    await e.save();
    res.status(id ? 200 : 201).json(e);
  } catch (e) { sendFailure(res, e); }
};

exports.comment = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    if (role !== 'teacher' && role !== 'admin') return bad(res, 403, 'A comment on a portfolio comes from a member of staff.');
    const e = await PortfolioEntry.findById(req.params.entryId);
    if (!e || sid(e.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such entry.');
    if (!await maySee(req, e.studentId)) return bad(res, 403, 'That learner is not one of yours.');
    if (e.state !== 'Published') return bad(res, 400, 'This is still a draft. A learner’s unfinished writing is not for commenting on.');
    const text = clean(req.body?.text, 4000);
    if (!text) return bad(res, 400, 'What is the comment?');
    // Deliberately no mark. A portfolio with a number on it becomes a gradebook, and the thing a
    // portfolio is for stops happening.
    if (req.body?.mark !== undefined || req.body?.score !== undefined) {
      return bad(res, 400, 'A portfolio entry does not take a mark. Put a mark where marks live; this is for what the learner should know.');
    }
    e.comments = [...(e.comments || []), {
      byId: userId, byName: req.actorName || '', at: new Date(), text,
      visibleToGuardian: !!req.body?.visibleToGuardian,
    }].slice(-50);
    await e.save();
    res.json({ comments: e.comments.length });
  } catch (e) { sendFailure(res, e); }
};

exports.share = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const today = await SD.today(schoolId);
    const pf = await Portfolio.findOne({ schoolId, studentId: req.params.studentId });
    if (!pf) return bad(res, 404, 'There is no portfolio for that learner.');
    const isOwner = role === 'student' && sid(userId) === sid(pf.studentId);
    if (!isOwner && role !== 'admin') return bad(res, 403, 'Only the learner shares their own work.');
    const b = req.body || {};
    const days = Math.max(1, Math.min(365, num(b.days) || 90));
    if (b.expiresOn && !isDay(b.expiresOn)) return bad(res, 400, 'The expiry should look like 2027-03-14.');
    if (b.expiresOn && b.expiresOn <= today) return bad(res, 400, 'That expiry has already passed.');
    const share = PF.makeShare(pf, { label: b.label, expiresOn: b.expiresOn, byName: req.actorName || '', todayKey: today, days });
    await pf.save();
    res.status(201).json({
      share: { token: share.token, label: share.label, expiresOn: share.expiresOn },
      note: `This link stops working on ${share.expiresOn}. Anything in the portfolio showing a face or a voice is left out of it.`,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.revokeShare = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const pf = await Portfolio.findOne({ schoolId, studentId: req.params.studentId });
    if (!pf) return bad(res, 404, 'There is no portfolio for that learner.');
    const isOwner = role === 'student' && sid(userId) === sid(pf.studentId);
    if (!isOwner && role !== 'admin') return bad(res, 403, 'Only the learner withdraws their own link.');
    const token = clean(req.body?.token, 80);
    const share = (pf.shares || []).find((s) => s.token === token);
    if (!share) return bad(res, 404, 'No such link.');
    if (share.revokedAt) return res.json({ already: true });
    share.revokedAt = new Date();
    share.revokedReason = clean(req.body?.reason, 500);
    await pf.save();
    res.json({ revoked: true });
  } catch (e) { sendFailure(res, e); }
};

exports.requestDeletion = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const today = await SD.today(schoolId);
    const pf = await Portfolio.findOne({ schoolId, studentId: req.params.studentId });
    if (!pf) return bad(res, 404, 'There is no portfolio for that learner.');
    const isOwner = role === 'student' && sid(userId) === sid(pf.studentId);
    if (!isOwner && role !== 'admin') return bad(res, 403, 'A learner asks for their own work to be removed.');
    if (pf.deletionRequestedOn) return res.json({ already: true, dueOn: pf.deletionDueOn });
    const out = PF.requestDeletion(pf, { reason: req.body?.reason, todayKey: today });
    await pf.save();
    res.json({
      requested: true,
      dueOn: out.dueOn,
      // Honest about both halves: not instant, and not refused.
      note: `Every share link has been withdrawn now, and the work is removed on ${out.dueOn}. The school keeps it for ${out.retentionDays} days because it has records it must be able to produce; after that it is gone.`,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.deletionQueue = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const rows = await PF.dueForDeletion(schoolId, today);
    res.json({
      today,
      due: rows.map((p) => ({ _id: p._id, studentName: p.studentName, requestedOn: p.deletionRequestedOn, dueOn: p.deletionDueOn })),
    });
  } catch (e) { sendFailure(res, e); }
};
