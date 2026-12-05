// Lesson plans and the templates they start from (M03).
//
// The one rule worth stating: whoever writes a plan does not approve it. That is the same
// separation the rest of the product uses for leave, pay runs, exam papers and fee proofs, and it
// is the reason a lesson has states rather than a single `approved` flag — a returned plan has to
// carry the reason it was returned.
//
// A lesson can only use content the author may actually see, checked at save rather than at read,
// so a plan cannot be built on a publisher's book the school has no licence for and then fail in
// front of a class.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const Lesson = require('../models/Lesson');
const ContentItem = require('../models/ContentItem');
const CurOutcome = require('../models/CurOutcome');
const Teacher = require('../models/Teacher');
const Class = require('../models/Class');
const R = require('../utils/content/repository');
const SD = require('../utils/schoolDay');

const bad = (res, code, message) => res.status(code).json({ message });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);

/** The classes this person may plan for, or null for the whole school. */
async function ownClassIds(req) {
  const { role, userId } = req.user;
  if (role === 'admin' || role === 'superadmin') return null;
  if (role !== 'teacher') return [];
  const t = await Teacher.findById(userId);
  if (!t) return [];
  const own = new Set();
  (t.classIds || []).forEach((c) => own.add(sid(c)));
  (t.subjectClassAssignments || []).forEach((a) => a && a.classId && own.add(sid(a.classId)));
  if (t.classTeacherOf) own.add(sid(t.classTeacherOf));
  return [...own];
}

const sectionsFrom = (raw) => (Array.isArray(raw) ? raw : []).slice(0, 30).map((s) => ({
  heading: clean(s?.heading, 200),
  body: clean(s?.body, 20000),
  minutes: Number(s?.minutes) || 0,
  required: !!s?.required,
}));

exports.list = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const mine = await ownClassIds(req);
    const q = { schoolId, isTemplate: req.query.templates === '1' };
    if (req.query.state) q.state = clean(req.query.state, 20);
    if (req.query.classId) q.classId = req.query.classId;
    if (req.query.from || req.query.to) {
      q.onDate = {};
      if (req.query.from) q.onDate.$gte = clean(req.query.from, 10);
      if (req.query.to) q.onDate.$lte = clean(req.query.to, 10);
    }
    let list = await Lesson.find(q);
    // A teacher sees their own plans and the templates; they do not read another teacher's drafts.
    if (mine !== null && !q.isTemplate) {
      list = list.filter((l) => sid(l.authorId) === sid(req.user.userId) || (mine.includes(sid(l.classId)) && l.state === 'Approved'));
    }
    res.json(list
      .sort((a, b) => String(b.onDate || '').localeCompare(String(a.onDate || '')) || String(a.title).localeCompare(String(b.title)))
      .slice(0, 300));
  } catch (e) { sendFailure(res, e); }
};

exports.get = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const today = await SD.today(schoolId);
    const l = await Lesson.findById(req.params.id);
    if (!l || sid(l.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such lesson.');
    const mine = await ownClassIds(req);
    const ownIt = sid(l.authorId) === sid(userId);
    if (mine !== null && !l.isTemplate && !ownIt && !(mine.includes(sid(l.classId)) && l.state === 'Approved')) {
      return bad(res, 403, 'That lesson plan belongs to another teacher.');
    }
    const outcomes = (l.outcomeIds || []).length ? await CurOutcome.find({ _id: { $in: l.outcomeIds } }) : [];
    const content = (l.contentIds || []).length ? await ContentItem.find({ _id: { $in: l.contentIds } }) : [];
    res.json({
      lesson: l,
      outcomes: outcomes.map((o) => ({ _id: o._id, code: o.code, statement: o.statement, measurable: o.measurable })),
      // An item whose licence lapsed after the plan was written shows here as unusable, with the
      // reason, rather than disappearing from the plan.
      content: content.map((c) => ({
        ...R.publicShape(c, role, today),
        usable: R.mayView(c, role, today),
        refusal: R.mayView(c, role, today) ? '' : R.refusalFor(c, role, today),
      })),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.create = async (req, res) => {
  try {
    const { schoolId, userId, role } = req.user;
    const name = req.actorName || '';
    const today = await SD.today(schoolId);
    const b = req.body || {};
    if (!clean(b.title)) return bad(res, 400, 'A lesson needs a title.');
    const isTemplate = !!b.isTemplate;
    if (isTemplate && role !== 'admin' && role !== 'superadmin') return bad(res, 403, 'Templates are set up by an administrator.');

    const mine = await ownClassIds(req);
    if (!isTemplate) {
      if (!b.classId) return bad(res, 400, 'Which class is this lesson for?');
      const cls = await Class.findById(b.classId);
      if (!cls || sid(cls.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such class.');
      if (mine !== null && !mine.includes(sid(b.classId))) return bad(res, 403, 'You do not teach that class.');
      if (b.onDate && !/^\d{4}-\d{2}-\d{2}$/.test(clean(b.onDate, 10))) return bad(res, 400, 'The date should look like 2026-03-14.');
    }

    // Content the author cannot see cannot be put in a plan.
    let contentIds = Array.isArray(b.contentIds) ? b.contentIds.slice(0, 40) : [];
    if (contentIds.length) {
      const items = await ContentItem.find({ _id: { $in: contentIds } });
      for (const i of items) {
        if (sid(i.schoolId) !== sid(schoolId)) return bad(res, 403, 'One of those items belongs to another school.');
        if (!R.mayView(i, role, today)) return bad(res, 403, `"${i.title}" cannot go in a plan: ${R.refusalFor(i, role, today)}`);
      }
      contentIds = items.map((i) => i._id);
    }

    let sections = sectionsFrom(b.sections);
    if (b.templateId) {
      const t = await Lesson.findById(b.templateId);
      if (!t || sid(t.schoolId) !== sid(schoolId) || !t.isTemplate) return bad(res, 404, 'No such template.');
      if (!sections.length) sections = sectionsFrom(t.sections);
    }

    const l = await Lesson.create({
      schoolId,
      title: clean(b.title),
      titleUr: clean(b.titleUr),
      isTemplate,
      templateId: b.templateId || null,
      spaceId: b.spaceId || null,
      classId: isTemplate ? null : b.classId,
      subjectId: b.subjectId || null,
      teacherId: b.teacherId || (role === 'teacher' ? userId : null),
      onDate: isTemplate ? '' : clean(b.onDate, 10),
      period: Number(b.period) || 0,
      minutes: Number(b.minutes) || 0,
      outcomeIds: Array.isArray(b.outcomeIds) ? b.outcomeIds.slice(0, 40) : [],
      textbookId: b.textbookId || null,
      chapterNo: Number(b.chapterNo) || 0,
      sections,
      contentIds,
      authorId: userId,
      authorName: name || '',
    });
    res.status(201).json(l);
  } catch (e) { sendFailure(res, e); }
};

exports.update = async (req, res) => {
  try {
    const { schoolId, userId, role } = req.user;
    const today = await SD.today(schoolId);
    const l = await Lesson.findById(req.params.id);
    if (!l || sid(l.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such lesson.');
    const isAdmin = role === 'admin' || role === 'superadmin';
    if (!isAdmin && sid(l.authorId) !== sid(userId)) return bad(res, 403, 'That lesson plan belongs to another teacher.');
    if (l.state === 'Approved' && !isAdmin) return bad(res, 400, 'This plan has been approved. Ask for it to be returned before changing it.');
    if (l.state === 'Submitted' && !isAdmin) return bad(res, 400, 'This plan is waiting to be reviewed. Withdraw it first if you want to change it.');

    const b = req.body || {};
    for (const f of ['title', 'titleUr']) if (b[f] !== undefined) l[f] = clean(b[f]);
    if (b.onDate !== undefined && !l.isTemplate) {
      if (b.onDate && !/^\d{4}-\d{2}-\d{2}$/.test(clean(b.onDate, 10))) return bad(res, 400, 'The date should look like 2026-03-14.');
      l.onDate = clean(b.onDate, 10);
    }
    for (const f of ['period', 'minutes', 'chapterNo']) if (b[f] !== undefined) l[f] = Number(b[f]) || 0;
    if (b.subjectId !== undefined) l.subjectId = b.subjectId || null;
    if (b.textbookId !== undefined) l.textbookId = b.textbookId || null;
    if (Array.isArray(b.outcomeIds)) l.outcomeIds = b.outcomeIds.slice(0, 40);
    if (Array.isArray(b.sections)) l.sections = sectionsFrom(b.sections);
    if (Array.isArray(b.contentIds)) {
      const items = await ContentItem.find({ _id: { $in: b.contentIds.slice(0, 40) } });
      for (const i of items) {
        if (sid(i.schoolId) !== sid(schoolId)) return bad(res, 403, 'One of those items belongs to another school.');
        if (!R.mayView(i, role, today)) return bad(res, 403, `"${i.title}" cannot go in a plan: ${R.refusalFor(i, role, today)}`);
      }
      l.contentIds = items.map((i) => i._id);
    }
    await l.save();
    res.json(l);
  } catch (e) { sendFailure(res, e); }
};

// Submitting it for review. A template is never submitted — it has no class and no date.
exports.submit = async (req, res) => {
  try {
    const { schoolId, userId, role } = req.user;
    const l = await Lesson.findById(req.params.id);
    if (!l || sid(l.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such lesson.');
    if (l.isTemplate) return bad(res, 400, 'A template is not reviewed; the plans made from it are.');
    if (sid(l.authorId) !== sid(userId) && role !== 'admin') return bad(res, 403, 'That lesson plan belongs to another teacher.');
    if (!['Draft', 'Returned'].includes(l.state)) return bad(res, 400, `This plan is ${l.state.toLowerCase()}, so there is nothing to submit.`);

    // The sections a template marked as required have to be filled in. Checked here rather than
    // on every keystroke, because a plan is written over days.
    if (l.templateId) {
      const t = await Lesson.findById(l.templateId);
      const need = (t?.sections || []).filter((s) => s.required).map((s) => s.heading);
      const have = new Map((l.sections || []).map((s) => [s.heading, String(s.body || '').trim()]));
      const empty = need.filter((h) => !have.get(h));
      if (empty.length) return bad(res, 400, `The template asks for these to be filled in: ${empty.join(', ')}.`);
    }
    if (!(l.outcomeIds || []).length) {
      return bad(res, 400, 'Tag the plan to at least one outcome, or coverage reporting cannot see it.');
    }
    l.state = 'Submitted';
    l.submittedAt = new Date();
    await l.save();
    res.json(l);
  } catch (e) { sendFailure(res, e); }
};

// Reviewing it. Whoever wrote it cannot be the one who approves it — the same rule as everywhere
// else in the product, and the reason it is checked here rather than trusted to the screen.
exports.review = async (req, res) => {
  try {
    const { schoolId, userId, role } = req.user;
    const name = req.actorName || '';
    const l = await Lesson.findById(req.params.id);
    if (!l || sid(l.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such lesson.');
    if (l.state !== 'Submitted') return bad(res, 400, 'Only a submitted plan can be reviewed.');
    if (sid(l.authorId) === sid(userId)) {
      return bad(res, 403, 'Whoever wrote a plan cannot be the one who approves it. Ask another member of staff.');
    }
    const approve = req.body?.approve !== false;
    const note = clean(req.body?.note, 2000);
    if (!approve && !note) return bad(res, 400, 'Say why it is being returned, so it can be fixed.');
    l.state = approve ? 'Approved' : 'Returned';
    l.reviewedById = userId;
    l.reviewedByName = name || '';
    l.reviewedAt = new Date();
    l.reviewNote = note;
    await l.save();
    res.json(l);
  } catch (e) { sendFailure(res, e); }
};

// What is waiting to be reviewed, excluding this person's own plans — because those are the ones
// they cannot act on, and a tray full of them is a tray nobody trusts.
exports.pending = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const list = await Lesson.find({ schoolId, state: 'Submitted' });
    const theirs = list.filter((l) => sid(l.authorId) !== sid(userId));
    res.json({
      waiting: theirs.length,
      mineWaiting: list.length - theirs.length,
      lessons: theirs
        .sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0))
        .map((l) => ({ _id: l._id, title: l.title, authorName: l.authorName, classId: l.classId, onDate: l.onDate, submittedAt: l.submittedAt })),
    });
  } catch (e) { sendFailure(res, e); }
};
