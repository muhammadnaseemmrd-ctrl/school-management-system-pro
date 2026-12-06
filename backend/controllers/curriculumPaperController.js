// Drafting, reviewing, approving and printing a term paper built from the chapters a class was actually taught.
//
// The draft is a proposal. Every question is shown to the teacher, who may swap or remove any of them, and the paper
// is nothing until that teacher approves it. Two rules are enforced rather than trusted: a chapter nobody has marked
// taught cannot be asked for, and only questions tagged to the chosen chapters are eligible — so an untaught chapter
// cannot reach a paper even by accident.
const mongoose = require('../lib/pgdoc');
const Textbook = require('../models/Textbook');
const Coverage = require('../models/ChapterCoverage');
const Paper = require('../models/TermPaper');
const Item = require('../models/QuestionItem');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const School = require('../models/School');
const { audit } = require('../utils/audit');
const S = require('../utils/assess/service');
const P = require('../utils/curriculum/paper');
const C = require('./curriculumController');

const { oid, sid, who, bad, wrap } = S;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const paperView = C.paperView;

const pool = async (schoolId, textbookId, subjectId, chapters) =>
  Item.find({ schoolId, textbookId, subjectId, chapterNo: { $in: chapters }, current: true, state: 'Active' })
    .select('_id itemKey version kind marks chapterNo stem topic difficulty bloom');

const draw = (plan, items, seed) => {
  const { picked, shortfall } = P.fill(plan.rules, items, seed);
  return {
    items: picked.map((p) => ({
      ref: p._id, itemKey: p.itemKey, version: p.version, kind: p.kind,
      marks: p._marks, chapterNo: p.chapterNo, stem: String(p.stem || '').slice(0, 2000), section: p._section,
    })),
    shortfall,
  };
};

/* ───────────────────────── draft ───────────────────────── */

exports.draft = wrap('draft', async (req, res) => {
  const schoolId = sid(req); const w = who(req); const scope = await S.scopeOf(req); const b = req.body || {};
  const classId = oid(b.classId); const subjectId = oid(b.subjectId); const textbookId = oid(b.textbookId);
  if (!classId || !subjectId || !textbookId) return bad(res, 400, 'Choose the class, the subject and the book.');
  if (!S.covers(scope, classId, subjectId)) return bad(res, 403, 'You do not teach this class and subject.');

  const [cls, book] = await Promise.all([
    Class.findOne({ _id: classId, schoolId }).select('standard division'),
    Textbook.findOne({ _id: textbookId, schoolId }),
  ]);
  if (!cls) return bad(res, 404, 'Class not found.');
  if (!book) return bad(res, 404, 'Book not found.');
  if (book.state === 'Retired') return bad(res, 422, 'That book has been retired. Choose the edition the class is using.');

  const asked = C.chapterList(b.chapters);
  if (!asked.length) return bad(res, 400, 'Say which chapters you have taught.');
  const unknown = asked.filter((n) => !(book.chapters || []).some((c) => c.no === n));
  if (unknown.length) return bad(res, 404, `This book has no chapter ${unknown.join(', ')}.`);

  // the rule the public page promises: only chapters this class was actually taught
  const marked = await Coverage.find({ schoolId, classId, subjectId, textbookId, chapterNo: { $in: asked }, status: { $in: ['taught', 'partly'] } }).select('chapterNo');
  const taught = new Set(marked.map((m) => m.chapterNo));
  const untaught = asked.filter((n) => !taught.has(n));
  if (untaught.length) {
    return bad(res, 422, `Chapter ${untaught.join(', ')} is not marked as taught for this class, so it cannot go on the paper. Mark it taught first if the class has covered it.`, { code: 'NOT_TAUGHT', chapters: untaught });
  }

  const totalMarks = Math.floor(Number(b.totalMarks) || 50);
  if (!Number.isInteger(totalMarks) || totalMarks < 5 || totalMarks > 500) return bad(res, 400, 'The paper must be worth between 5 and 500 marks.');
  const durationMin = Math.max(10, Math.min(360, Math.floor(Number(b.durationMin) || 90)));

  const weights = {};
  for (const c of book.chapters || []) if (asked.includes(c.no) && Number(c.weight) > 0) weights[c.no] = Number(c.weight);
  const plan = P.planFor({ totalMarks, mix: b.mix, chapters: asked, weights });
  const seed = P.seedOf();
  const items = await pool(schoolId, textbookId, subjectId, asked);
  const drawn = draw(plan, items, seed);

  // When nothing could be placed, say why rather than reporting a shortfall and leaving the person
  // to guess. A paper finds its questions by the book and chapter written on each question, and a
  // question saved without those is invisible here however many of them the bank holds — which is
  // what an empty paper almost always means.
  let why = '';
  if (!drawn.items.length) {
    const [anyForBook, anyForSubject, total] = await Promise.all([
      Item.countDocuments({ schoolId, textbookId, current: true, state: 'Active' }),
      Item.countDocuments({ schoolId, subjectId, current: true, state: 'Active' }),
      Item.countDocuments({ schoolId, current: true }),
    ]);
    const chapters = `chapter${asked.length === 1 ? '' : 's'} ${asked.join(', ')}`;
    if (!total) {
      why = 'The question bank is empty. Add questions under Quizzes & exams → Question bank, give each one this book and chapter, and make it active.';
    } else if (!anyForBook) {
      const draftsForSubject = await Item.countDocuments({ schoolId, subjectId, current: true, state: 'Draft' });
      why = anyForSubject
        ? `There are ${anyForSubject} active question${anyForSubject === 1 ? '' : 's'} for this subject, but none of them says which book and chapter it belongs to, so none can be put on a paper. Open each one in the question bank and set its book and chapter.`
        : `No active question in the bank belongs to this book.${draftsForSubject ? ` ${draftsForSubject} question${draftsForSubject === 1 ? ' is' : 's are'} still a draft for this subject — a draft is never used on a paper, so make them active.` : ''} Add questions for ${chapters} and set the book and chapter on each.`;
    } else {
      why = `There are questions for this book, but none for ${chapters}. Add some, or draw the paper from the chapters that do have questions.`;
    }
  }

  const subject = await Subject.findOne({ _id: subjectId, schoolId }).select('name');
  const title = str(b.title, 160) || `${subject?.name || 'Paper'} — ${cls.standard}-${cls.division} — ${str(b.term, 60) || 'First term'}`;

  const doc = await Paper.create({
    schoolId, title, classId, subjectId, textbookId, chapters: asked, term: str(b.term, 60) || 'First term',
    totalMarks: drawn.items.reduce((n, i) => n + (Number(i.marks) || 0), 0), askedMarks: totalMarks,
    durationMin, mix: plan.mix, items: drawn.items, shortfall: drawn.shortfall, seed,
    state: 'Draft', byId: w.id, byName: w.name,
  });
  await audit(req, { action: 'curriculum.paper.draft', entityType: 'TermPaper', entityId: doc._id, schoolId, detail: { chapters: asked, asked: totalMarks, placed: drawn.items.length } });
  res.status(201).json({
    paper: paperView(doc, true),
    plan: { sections: plan.sections.map((s) => ({ id: s.id, label: s.label, count: s.count, marks: s.marks })) },
    note: why || P.shortfallSentence(drawn.shortfall, plan.sections),
    empty: !drawn.items.length,
  });
});

/* ───────────────────────── read ───────────────────────── */

const loadPaper = async (req, id) => Paper.findOne({ _id: oid(id), schoolId: sid(req) });
const mayTouch = async (req, p) => {
  const scope = await S.scopeOf(req);
  return scope.admin || String(p.byId) === String(req.user.userId) || S.covers(scope, p.classId, p.subjectId);
};

exports.papers = wrap('papers', async (req, res) => {
  const schoolId = sid(req); const scope = await S.scopeOf(req);
  const q = { schoolId };
  if (oid(req.query.classId)) q.classId = oid(req.query.classId);
  if (oid(req.query.subjectId)) q.subjectId = oid(req.query.subjectId);
  if (['Draft', 'Approved', 'Withdrawn'].includes(req.query.state)) q.state = req.query.state;
  const rows = await Paper.find(q).sort({ createdAt: -1 }).limit(200);
  const mine = rows.filter((p) => scope.admin || String(p.byId) === String(req.user.userId) || S.covers(scope, p.classId, p.subjectId));
  res.json({ papers: mine.map((p) => paperView(p)) });
});

exports.paper = wrap('paper', async (req, res) => {
  const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  const [cls, subject, book] = await Promise.all([
    Class.findOne({ _id: p.classId, schoolId: p.schoolId }).select('standard division'),
    Subject.findOne({ _id: p.subjectId, schoolId: p.schoolId }).select('name'),
    Textbook.findOne({ _id: p.textbookId, schoolId: p.schoolId }).select('series edition chapters'),
  ]);
  res.json({
    paper: paperView(p, true),
    className: cls ? `${cls.standard}-${cls.division}` : '',
    subjectName: subject?.name || '',
    bookLabel: book ? `${book.series}${book.edition ? ` (${book.edition})` : ''}` : '',
    chapterTitles: (book?.chapters || []).filter((c) => p.chapters.includes(c.no)).map((c) => ({ no: c.no, title: c.title })),
    sections: P.SECTIONS.map((s) => ({ id: s.id, label: s.label })),
  });
});

/* ───────────────────────── the teacher's review ───────────────────────── */

exports.redraw = wrap('redraw', async (req, res) => {
  const schoolId = sid(req); const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  if (p.state !== 'Draft') return bad(res, 422, 'This paper has been approved. Draft a new one instead of changing it.');
  const book = await Textbook.findOne({ _id: p.textbookId, schoolId });
  if (!book) return bad(res, 404, 'Book not found.');
  const weights = {};
  for (const c of book.chapters || []) if (p.chapters.includes(c.no) && Number(c.weight) > 0) weights[c.no] = Number(c.weight);
  const plan = P.planFor({ totalMarks: p.askedMarks || p.totalMarks, mix: p.mix, chapters: p.chapters, weights });
  const seed = P.seedOf();
  const items = await pool(schoolId, p.textbookId, p.subjectId, p.chapters);
  const drawn = draw(plan, items, seed);
  p.items = drawn.items; p.shortfall = drawn.shortfall; p.seed = seed;
  p.totalMarks = drawn.items.reduce((n, i) => n + (Number(i.marks) || 0), 0);
  await p.save();
  await audit(req, { action: 'curriculum.paper.redraw', entityType: 'TermPaper', entityId: p._id, schoolId, detail: { placed: drawn.items.length } });
  res.json({ paper: paperView(p, true), note: P.shortfallSentence(drawn.shortfall, plan.sections) });
});

// Remove one question, or put another in its place. The replacement must come from a chapter on this paper.
exports.swap = wrap('swap', async (req, res) => {
  const schoolId = sid(req); const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  if (p.state !== 'Draft') return bad(res, 422, 'This paper has been approved. Draft a new one instead of changing it.');
  const ref = oid(req.body?.ref);
  const at = (p.items || []).findIndex((i) => String(i.ref) === String(ref));
  if (at < 0) return bad(res, 404, 'That question is not on this paper.');
  const old = p.items[at];

  if (req.body?.drop) {
    p.items.splice(at, 1);
    p.totalMarks = p.items.reduce((n, i) => n + (Number(i.marks) || 0), 0);
    await p.save();
    await audit(req, { action: 'curriculum.paper.drop', entityType: 'TermPaper', entityId: p._id, schoolId, detail: { ref: String(ref) } });
    return res.json({ paper: paperView(p, true), note: p.totalMarks !== p.askedMarks ? `This paper now comes to ${p.totalMarks} marks, not ${p.askedMarks}. Put another question in, or change the total.` : '' });
  }

  const withRef = oid(req.body?.with);
  if (!withRef) {
    // no replacement named: find one the paper is not already using, from the same chapter and kind
    const items = await pool(schoolId, p.textbookId, p.subjectId, p.chapters);
    const used = new Set((p.items || []).map((i) => String(i.ref)));
    const next = items.find((i) => !used.has(String(i._id)) && Number(i.chapterNo) === Number(old.chapterNo) && i.kind === old.kind);
    if (!next) return bad(res, 422, `The bank has no other ${old.kind} question for chapter ${old.chapterNo}. Add one, or remove this question instead.`);
    p.items[at] = { ref: next._id, itemKey: next.itemKey, version: next.version, kind: next.kind, marks: old.marks, chapterNo: next.chapterNo, stem: String(next.stem || '').slice(0, 2000), section: old.section };
  } else {
    const next = await Item.findOne({ _id: withRef, schoolId, current: true, state: 'Active' }).select('_id itemKey version kind marks chapterNo stem');
    if (!next) return bad(res, 404, 'That question is not in the bank.');
    if (!p.chapters.includes(Number(next.chapterNo))) return bad(res, 422, `That question belongs to chapter ${next.chapterNo || '(none)'}, which is not on this paper. Only the chapters you taught may appear.`);
    if ((p.items || []).some((i) => String(i.ref) === String(next._id))) return bad(res, 409, 'That question is already on this paper.');
    p.items[at] = { ref: next._id, itemKey: next.itemKey, version: next.version, kind: next.kind, marks: old.marks, chapterNo: next.chapterNo, stem: String(next.stem || '').slice(0, 2000), section: old.section };
  }
  p.totalMarks = p.items.reduce((n, i) => n + (Number(i.marks) || 0), 0);
  await p.save();
  await audit(req, { action: 'curriculum.paper.swap', entityType: 'TermPaper', entityId: p._id, schoolId, detail: { out: String(ref), in: String(p.items[at].ref) } });
  res.json({ paper: paperView(p, true), note: '' });
});

/* ───────────────────────── approve, withdraw, print ───────────────────────── */

exports.approve = wrap('approve', async (req, res) => {
  const schoolId = sid(req); const w = who(req); const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  if (p.state === 'Approved') return bad(res, 409, 'This paper is already approved.');
  if (!(p.items || []).length) return bad(res, 422, 'This paper has no questions on it yet.');
  p.state = 'Approved'; p.approvedById = w.id; p.approvedByName = w.name; p.approvedAt = new Date();
  await p.save();
  await audit(req, { action: 'curriculum.paper.approve', entityType: 'TermPaper', entityId: p._id, schoolId, detail: { marks: p.totalMarks, questions: p.items.length } });
  res.json({ paper: paperView(p, true) });
});

exports.withdraw = wrap('withdraw', async (req, res) => {
  const schoolId = sid(req); const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  const reason = str(req.body?.reason, 300);
  if (reason.length < 5) return bad(res, 400, 'Say why this paper is being withdrawn.');
  p.state = 'Withdrawn'; p.withdrawnReason = reason; await p.save();
  await audit(req, { action: 'curriculum.paper.withdraw', entityType: 'TermPaper', entityId: p._id, schoolId, detail: { reason } });
  res.json({ paper: paperView(p, true) });
});

// Everything the printed sheet needs, in order, with the answers kept out of it.
exports.print = wrap('print', async (req, res) => {
  const schoolId = sid(req); const p = await loadPaper(req, req.params.id);
  if (!p) return bad(res, 404, 'Paper not found.');
  if (!(await mayTouch(req, p))) return bad(res, 403, 'This paper belongs to another class.');
  if (p.state !== 'Approved') return bad(res, 422, 'Approve the paper before printing it.');
  const [school, cls, subject, book] = await Promise.all([
    School.findOne({ _id: schoolId }).select('name nameUr'),
    Class.findOne({ _id: p.classId, schoolId }).select('standard division'),
    Subject.findOne({ _id: p.subjectId, schoolId }).select('name'),
    Textbook.findOne({ _id: p.textbookId, schoolId }).select('series edition'),
  ]);
  const full = await Item.find({ _id: { $in: (p.items || []).map((i) => i.ref) }, schoolId }).select('_id stem stemUr kind options marks');
  const byId = new Map(full.map((f) => [String(f._id), f]));
  const sections = P.SECTIONS.map((s) => {
    const rows = (p.items || []).filter((i) => i.section === s.id);
    return {
      id: s.id, label: s.label, marks: rows.reduce((n, i) => n + (Number(i.marks) || 0), 0),
      questions: rows.map((i, n) => {
        const f = byId.get(String(i.ref));
        return {
          n: n + 1, marks: i.marks, kind: i.kind, chapterNo: i.chapterNo,
          stem: f?.stem || i.stem, stemUr: f?.stemUr || '',
          options: (f?.options || []).map((o) => ({ text: o.text, textUr: o.textUr })),   // no 'correct' flag leaves the server
        };
      }),
    };
  }).filter((s) => s.questions.length);
  res.json({
    header: {
      schoolName: school?.name || '', schoolNameUr: school?.nameUr || '',
      title: p.title, className: cls ? `${cls.standard}-${cls.division}` : '', subjectName: subject?.name || '',
      bookLabel: book ? `${book.series}${book.edition ? ` (${book.edition})` : ''}` : '',
      term: p.term, totalMarks: p.totalMarks, durationMin: p.durationMin,
      chapters: p.chapters, approvedByName: p.approvedByName, approvedAt: p.approvedAt,
    },
    sections,
  });
});
