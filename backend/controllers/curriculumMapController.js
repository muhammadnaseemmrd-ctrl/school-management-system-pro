// Standards frameworks, outcomes and the maps between them (M03).
//
// This is the layer the rest of M03 and M10 are tagged against, so the rules here are about
// authorship rather than about teaching. A framework somebody else published may be read by every
// school and edited by none: the SNC is not ours to rewrite, and a school that disagrees with it
// writes its own and maps across. A school's own framework is editable while it is a draft and
// frozen once published, because tagging done against version 1 has to keep meaning version 1.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const CurFramework = require('../models/CurFramework');
const CurOutcome = require('../models/CurOutcome');
const CurLink = require('../models/CurLink');
const O = require('../utils/curriculum/outcomes');
const SD = require('../utils/schoolDay');

const bad = (res, code, message) => res.status(code).json({ message });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);

// A school reads its own frameworks and every shared pack. It never sees another school's.
const visibleTo = (schoolId) => ({ $or: [{ schoolId }, { schoolId: null }] });

// Editable only if it belongs to this school and is still a draft. A shared pack fails the first
// test; a published framework fails the second.
const editable = (fw, schoolId) => sid(fw.schoolId) === sid(schoolId) && fw.state === 'Draft';

const whyNotEditable = (fw, schoolId) => {
  if (sid(fw.schoolId) !== sid(schoolId)) {
    return fw.schoolId ? 'That framework belongs to another school.'
      : `${fw.title} was published by ${fw.publisher || 'somebody else'}, so it cannot be edited here. Copy it and change the copy, or write your own and map across to it.`;
  }
  if (fw.state === 'Published') return 'This framework is published, so it is frozen. Publish a new version to change it.';
  if (fw.state === 'Retired') return 'This framework has been retired.';
  return '';
};

exports.meta = async (req, res) => {
  try {
    res.json({
      origins: ['National', 'Provincial', 'Board', 'International', 'School'],
      kinds: ['Strand', 'Standard', 'Benchmark', 'Outcome', 'Programme'],
      relations: ['serves', 'equivalent', 'requires'],
      strengths: ['exact', 'partial', 'related'],
      bloom: CurOutcome.MEASURABLE,
      unmeasurable: CurOutcome.UNMEASURABLE,
    });
  } catch (e) { sendFailure(res, e); }
};

// ── frameworks ──────────────────────────────────────────────────────────────

exports.frameworks = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = visibleTo(schoolId);
    if (req.query.state) q.state = clean(req.query.state, 20);
    const list = await CurFramework.find(q);
    const counts = {};
    const outcomes = await CurOutcome.find({ retired: false });
    for (const o of outcomes) counts[sid(o.frameworkId)] = (counts[sid(o.frameworkId)] || 0) + 1;
    res.json(list
      .map((f) => ({
        ...(f.toObject ? f.toObject() : f),
        outcomeCount: counts[sid(f._id)] || 0,
        shared: !f.schoolId,
        mayEdit: editable(f, schoolId),
      }))
      .sort((a, b) => (a.shared - b.shared) || String(a.title).localeCompare(String(b.title))));
  } catch (e) { sendFailure(res, e); }
};

exports.framework = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    const tree = await O.treeOf(fw._id, { includeRetired: req.query.retired === '1' });
    res.json({
      framework: { ...(fw.toObject ? fw.toObject() : fw), shared: !fw.schoolId, mayEdit: editable(fw, schoolId) },
      tree,
      levelNames: fw.levelNames || [],
    });
  } catch (e) { sendFailure(res, e); }
};

exports.createFramework = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const name = req.actorName || '';
    const b = req.body || {};
    if (!clean(b.code)) return bad(res, 400, 'A framework needs a code.');
    if (!clean(b.title)) return bad(res, 400, 'A framework needs a title.');
    const origin = clean(b.origin, 20) || 'School';
    const fw = await CurFramework.create({
      schoolId,
      code: clean(b.code, 40),
      title: clean(b.title),
      titleUr: clean(b.titleUr),
      origin,
      publisher: clean(b.publisher),
      country: clean(b.country, 4) || 'PK',
      province: clean(b.province, 60),
      programme: clean(b.programme, 80),
      grades: Array.isArray(b.grades) ? b.grades.map((g) => clean(g, 12)).filter(Boolean).slice(0, 40) : [],
      subjects: Array.isArray(b.subjects) ? b.subjects.map((s) => clean(s, 60)).filter(Boolean).slice(0, 60) : [],
      language: clean(b.language, 8) || 'en',
      version: clean(b.version, 12) || '1',
      levelNames: Array.isArray(b.levelNames) ? b.levelNames.map((l) => clean(l, 40)).filter(Boolean).slice(0, 8) : [],
      notes: clean(b.notes, 2000),
      createdById: userId,
      createdByName: name || '',
    });
    res.status(201).json(fw);
  } catch (e) { sendFailure(res, e); }
};

exports.updateFramework = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    if (!editable(fw, schoolId)) return bad(res, 403, whyNotEditable(fw, schoolId));
    const b = req.body || {};
    for (const f of ['title', 'titleUr', 'publisher', 'province', 'programme', 'notes']) {
      if (b[f] !== undefined) fw[f] = clean(b[f], f === 'notes' ? 2000 : 200);
    }
    if (Array.isArray(b.grades)) fw.grades = b.grades.map((g) => clean(g, 12)).filter(Boolean).slice(0, 40);
    if (Array.isArray(b.subjects)) fw.subjects = b.subjects.map((s) => clean(s, 60)).filter(Boolean).slice(0, 60);
    if (Array.isArray(b.levelNames)) fw.levelNames = b.levelNames.map((l) => clean(l, 40)).filter(Boolean).slice(0, 8);
    await fw.save();
    res.json(fw);
  } catch (e) { sendFailure(res, e); }
};

// Publishing freezes it. Nothing is copied and nothing is renumbered: the tagging already done
// keeps pointing at the same outcome ids, which is the whole reason for freezing rather than
// locking individual rows.
exports.publishFramework = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || sid(fw.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such framework.');
    if (fw.state !== 'Draft') return bad(res, 400, 'Only a draft can be published.');
    const n = await CurOutcome.countDocuments({ frameworkId: fw._id, retired: false });
    if (!n) return bad(res, 400, 'A framework with no outcomes in it cannot be published.');
    fw.state = 'Published';
    fw.publishedAt = new Date();
    await fw.save();
    res.json({ framework: fw, outcomes: n });
  } catch (e) { sendFailure(res, e); }
};

// A new version is a copy of the outcome tree, so last year's tagging stays pointed at last
// year's outcomes. The codes carry over, which is what makes a year-to-year comparison possible.
exports.reviseFramework = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const name = req.actorName || '';
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    const version = clean(req.body?.version, 12);
    if (!version) return bad(res, 400, 'The new version needs a number.');
    if (version === fw.version) return bad(res, 400, 'That is the version it already has.');

    let next;
    await mongoose.withTransaction(async () => {
      next = await CurFramework.create({
        schoolId,                                   // a copy of a shared pack becomes ours
        code: fw.code, title: fw.title, titleUr: fw.titleUr,
        origin: fw.origin, publisher: fw.publisher, country: fw.country, province: fw.province,
        programme: fw.programme, grades: fw.grades, subjects: fw.subjects, language: fw.language,
        version, state: 'Draft', supersedes: fw._id, levelNames: fw.levelNames,
        notes: fw.notes, createdById: userId, createdByName: name || '',
      });
      const old = await CurOutcome.find({ frameworkId: fw._id });
      const map = new Map();
      // Shallowest first, so a parent is always created before its children.
      for (const o of [...old].sort((a, b) => (a.depth || 0) - (b.depth || 0))) {
        const made = await CurOutcome.create({
          schoolId,
          frameworkId: next._id,
          code: o.code, statement: o.statement, statementUr: o.statementUr,
          parentId: o.parentId ? map.get(sid(o.parentId)) : null,
          path: (o.path || []).map((p) => map.get(sid(p))).filter(Boolean),
          depth: o.depth, position: o.position, kind: o.kind,
          verb: o.verb, bloom: o.bloom, measurable: o.measurable,
          grade: o.grade, subject: o.subject,
          synonyms: o.synonyms, keywords: o.keywords, retired: o.retired,
        });
        map.set(sid(o._id), made._id);
      }
    });
    const made = await CurOutcome.countDocuments({ frameworkId: next._id });
    res.status(201).json({ framework: next, outcomes: made });
  } catch (e) { sendFailure(res, e); }
};

// ── outcomes ────────────────────────────────────────────────────────────────

exports.outcomes = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    const q = { frameworkId: fw._id };
    if (req.query.retired !== '1') q.retired = false;
    if (req.query.grade) q.grade = clean(req.query.grade, 12);
    if (req.query.subject) q.subject = clean(req.query.subject, 60);
    const list = await CurOutcome.find(q);
    res.json(list.sort((a, b) => (a.depth - b.depth) || (a.position - b.position)
      || String(a.code).localeCompare(String(b.code), undefined, { numeric: true })));
  } catch (e) { sendFailure(res, e); }
};

exports.createOutcome = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw) return bad(res, 404, 'No such framework.');
    if (!editable(fw, schoolId)) return bad(res, 403, whyNotEditable(fw, schoolId));
    const b = req.body || {};
    if (!clean(b.code)) return bad(res, 400, 'An outcome needs a code.');
    if (!clean(b.statement)) return bad(res, 400, 'An outcome needs a statement.');

    const doc = new CurOutcome({
      schoolId,
      frameworkId: fw._id,
      code: clean(b.code, 40),
      statement: clean(b.statement, 1000),
      statementUr: clean(b.statementUr, 1000),
      kind: clean(b.kind, 20) || 'Outcome',
      position: Number(b.position) || 0,
      grade: clean(b.grade, 12),
      subject: clean(b.subject, 60),
      synonyms: Array.isArray(b.synonyms) ? b.synonyms.map((s) => clean(s, 200)).filter(Boolean).slice(0, 20) : [],
      keywords: Array.isArray(b.keywords) ? b.keywords.map((s) => clean(s, 60)).filter(Boolean).slice(0, 30) : [],
    });
    await O.place(doc, b.parentId || null);
    await doc.save();
    // Said rather than refused: an outcome nobody can assess is still an outcome somebody wrote,
    // and the audit lists them all. Refusing it would only move the bad verb into the statement.
    const note = doc.measurable ? '' : `"${doc.verb}" cannot be observed, so this outcome cannot be assessed as written. It is saved, and listed in the audit.`;
    res.status(201).json({ outcome: doc, note, similar: await O.similar(fw._id, doc.statement) });
  } catch (e) { sendFailure(res, e); }
};

exports.updateOutcome = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const o = await CurOutcome.findById(req.params.outcomeId);
    if (!o) return bad(res, 404, 'No such outcome.');
    const fw = await CurFramework.findById(o.frameworkId);
    if (!fw) return bad(res, 404, 'No such framework.');
    if (!editable(fw, schoolId)) return bad(res, 403, whyNotEditable(fw, schoolId));
    const b = req.body || {};
    for (const f of ['code', 'statement', 'statementUr', 'grade', 'subject', 'kind']) {
      if (b[f] !== undefined) o[f] = clean(b[f], f.startsWith('statement') ? 1000 : 60);
    }
    if (b.position !== undefined) o.position = Number(b.position) || 0;
    if (Array.isArray(b.synonyms)) o.synonyms = b.synonyms.map((s) => clean(s, 200)).filter(Boolean).slice(0, 20);
    if (Array.isArray(b.keywords)) o.keywords = b.keywords.map((s) => clean(s, 60)).filter(Boolean).slice(0, 30);
    if (b.retired !== undefined) o.retired = !!b.retired;

    if (b.parentId !== undefined && sid(b.parentId) !== sid(o.parentId)) {
      const moved = await O.reparent(o, b.parentId || null);
      return res.json({ outcome: o, movedWithIt: moved });
    }
    await O.place(o, o.parentId);
    await o.save();
    res.json({ outcome: o, note: o.measurable ? '' : `"${o.verb}" cannot be observed, so this outcome cannot be assessed as written.` });
  } catch (e) { sendFailure(res, e); }
};

// ── maps between outcomes ───────────────────────────────────────────────────

exports.links = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.relation) q.relation = clean(req.query.relation, 20);
    if (req.query.frameworkId) q.$or = [{ fromFrameworkId: req.query.frameworkId }, { toFrameworkId: req.query.frameworkId }];
    res.json(await CurLink.find(q));
  } catch (e) { sendFailure(res, e); }
};

exports.createLink = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const name = req.actorName || '';
    const b = req.body || {};
    if (!b.fromOutcomeId || !b.toOutcomeId) return bad(res, 400, 'A map needs both outcomes.');
    if (sid(b.fromOutcomeId) === sid(b.toOutcomeId)) return bad(res, 400, 'An outcome cannot be mapped to itself.');
    const from = await CurOutcome.findById(b.fromOutcomeId);
    const to = await CurOutcome.findById(b.toOutcomeId);
    if (!from || !to) return bad(res, 404, 'One of those outcomes does not exist.');

    // Both ends must be readable here: this school's own, or a shared pack.
    for (const o of [from, to]) {
      const fw = await CurFramework.findById(o.frameworkId);
      if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 403, 'That outcome belongs to another school.');
    }
    const relation = clean(b.relation, 20) || 'equivalent';
    if (relation === 'requires' && sid(from.frameworkId) !== sid(to.frameworkId)) {
      return bad(res, 400, 'A prerequisite only makes sense inside one framework.');
    }
    const link = await CurLink.create({
      schoolId,
      fromOutcomeId: from._id, toOutcomeId: to._id,
      fromFrameworkId: from.frameworkId, toFrameworkId: to.frameworkId,
      relation, strength: clean(b.strength, 20) || 'partial', note: clean(b.note, 500),
      byId: userId, byName: name || '',
    });

    // A prerequisite that closes a loop cannot be scheduled, so it is refused rather than stored
    // and reported later.
    if (relation === 'requires') {
      const g = await O.prerequisites(schoolId, from.frameworkId);
      if (g.cycles.length) {
        await CurLink.deleteOne({ _id: link._id });
        return bad(res, 400, 'That prerequisite closes a loop, so no teaching order could satisfy it.');
      }
    }
    res.status(201).json(link);
  } catch (e) { sendFailure(res, e); }
};

exports.removeLink = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const link = await CurLink.findById(req.params.linkId);
    if (!link || sid(link.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such map.');
    await CurLink.deleteOne({ _id: link._id });
    res.json({ removed: true });
  } catch (e) { sendFailure(res, e); }
};

// ── the reports the whole thing exists for ──────────────────────────────────

exports.coverage = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    res.json(await O.coverage(schoolId, fw._id, { classId: req.query.classId || null }));
  } catch (e) { sendFailure(res, e); }
};

exports.pacing = async (req, res) => {
  try {
    const { schoolId } = req.user;
    if (!req.query.classId) return bad(res, 400, 'Which class?');
    res.json(await O.pacing(schoolId, req.query.classId, await SD.today(schoolId)));
  } catch (e) { sendFailure(res, e); }
};

exports.prerequisites = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    res.json(await O.prerequisites(schoolId, fw._id));
  } catch (e) { sendFailure(res, e); }
};

exports.crosswalk = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const to = req.query.against;
    if (!to) return bad(res, 400, 'Which framework should this be compared against?');
    for (const id of [req.params.id, to]) {
      const fw = await CurFramework.findById(id);
      if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    }
    res.json(await O.crosswalk(schoolId, req.params.id, to));
  } catch (e) { sendFailure(res, e); }
};

// Everything a head of department or an inspector would ask, in one reply.
exports.audit = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const fw = await CurFramework.findById(req.params.id);
    if (!fw || (fw.schoolId && sid(fw.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such framework.');
    const cov = await O.coverage(schoolId, fw._id);
    const pre = await O.prerequisites(schoolId, fw._id);
    res.json({
      framework: { _id: fw._id, code: fw.code, title: fw.title, version: fw.version, state: fw.state },
      outcomes: cov.outcomes,
      notPlanned: cov.gaps.length,
      taughtInSeveralClasses: cov.overlaps.length,
      cannotBeAssessed: cov.unmeasurable.map((r) => ({ code: r.code, statement: r.statement })),
      prerequisiteLoops: pre.cycles,
      gaps: cov.gaps.slice(0, 50),
      overlaps: cov.overlaps.slice(0, 50),
    });
  } catch (e) { sendFailure(res, e); }
};
