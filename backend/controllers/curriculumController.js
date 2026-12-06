// Books, chapters, what was actually taught, and a term paper drafted from only that (the AI roadmap's first promise).
//
// The promise on the public page is "nothing untaught appears". That is enforced here rather than hoped for: a paper
// may only name chapters this teacher has marked taught for this class and subject, and only questions tagged to
// those chapters are eligible. Where the bank cannot fill the paper, the shortfall is reported in plain words.
const crypto = require('crypto');
const mongoose = require('../lib/pgdoc');
const Textbook = require('../models/Textbook');
const Coverage = require('../models/ChapterCoverage');
const Paper = require('../models/TermPaper');
const Item = require('../models/QuestionItem');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const { audit } = require('../utils/audit');
const S = require('../utils/assess/service');
const P = require('../utils/curriculum/paper');
const Contents = require('../utils/curriculum/contents');
const { trustedFile } = require('../utils/trustedFile');

const { oid, sid, who, bad, wrap } = S;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const chapterList = (raw) => [...new Set((Array.isArray(raw) ? raw : []).map((n) => Math.floor(Number(n))).filter((n) => Number.isInteger(n) && n > 0 && n <= 200))].sort((a, b) => a - b);

const bookView = (b, full = false) => ({
  _id: b._id, series: b.series, edition: b.edition, publisher: b.publisher, subjectId: b.subjectId, standard: b.standard,
  language: b.language, state: b.state, chapterCount: (b.chapters || []).length, createdByName: b.createdByName,
  label: `${b.series}${b.edition ? ` (${b.edition})` : ''}`,
  pdf: b.pdf ? { url: b.pdf.url, name: b.pdf.name, size: b.pdf.size, pages: b.pdf.pages, uploadedAt: b.pdf.uploadedAt, uploadedByName: b.pdf.uploadedByName } : null,
  ...(full ? { chapters: b.chapters || [] } : {}),
});
const paperView = (p, full = false) => ({
  _id: p._id, title: p.title, classId: p.classId, subjectId: p.subjectId, textbookId: p.textbookId, chapters: p.chapters,
  term: p.term, totalMarks: p.totalMarks, askedMarks: p.askedMarks, durationMin: p.durationMin, state: p.state,
  questionCount: (p.items || []).length, shortfall: p.shortfall || [], byName: p.byName,
  approvedByName: p.approvedByName, approvedAt: p.approvedAt, createdAt: p.createdAt,
  ...(full ? { items: p.items || [], mix: p.mix || {} } : {}),
});

const loadBook = async (req, id) => Textbook.findOne({ _id: oid(id), schoolId: sid(req) });

/* ───────────────────────── what the screens need to draw themselves ───────────────────────── */

exports.meta = wrap('meta', async (req, res) => {
  const schoolId = sid(req);
  const [subjects, classes] = await Promise.all([
    Subject.find({ schoolId }).select('name').sort({ name: 1 }),
    Class.find({ schoolId }).select('standard division').sort({ standard: 1, division: 1 }),
  ]);
  res.json({
    subjects: subjects.map((s) => ({ _id: s._id, name: s.name })),
    classes: classes.map((c) => ({ _id: c._id, name: `${c.standard}-${c.division}`, standard: String(c.standard) })),
    sections: P.SECTIONS.map((s) => ({ id: s.id, label: s.label, kinds: s.kinds, marksEach: s.marksEach })),
    defaultMix: P.DEFAULT_MIX,
    statuses: [{ id: 'taught', label: 'Taught' }, { id: 'partly', label: 'Partly taught' }, { id: 'planned', label: 'Not yet taught' }],
  });
});

/* ───────────────────────── books and their chapters ───────────────────────── */

exports.books = wrap('books', async (req, res) => {
  const q = { schoolId: sid(req) };
  if (oid(req.query.subjectId)) q.subjectId = oid(req.query.subjectId);
  if (req.query.standard) q.standard = str(req.query.standard, 20);
  if (['Draft', 'Active', 'Retired'].includes(req.query.state)) q.state = req.query.state;
  const rows = await Textbook.find(q).sort({ series: 1, edition: 1 });
  res.json({ books: rows.map((b) => bookView(b)) });
});

exports.book = wrap('book', async (req, res) => {
  const b = await loadBook(req, req.params.id);
  if (!b) return bad(res, 404, 'Book not found.');
  res.json({ book: bookView(b, true) });
});

// The browser uploads the PDF first and then sends back where it was put, so the address has to be
// checked: a client that can name any URL could point the whole school's copy of a book at any page
// on the internet. null means "take the file off this book".
const cleanPdf = (raw, w) => {
  if (raw === null) return { pdf: null };
  if (raw === undefined || typeof raw !== 'object') return { skip: true };
  if (!trustedFile(raw.url)) return { error: 'Upload the PDF through this page — a file from somewhere else cannot be attached.' };
  const size = Math.max(0, Math.floor(Number(raw.size) || 0));
  const pages = Math.max(0, Math.min(10000, Math.floor(Number(raw.pages) || 0)));
  return { pdf: { url: str(raw.url, 600), name: str(raw.name, 200), size, pages, uploadedAt: new Date(), uploadedByName: w?.name || '' } };
};

const cleanChapters = (raw) => {
  const seen = new Set(); const out = [];
  for (const c of Array.isArray(raw) ? raw : []) {
    const no = Math.floor(Number(c?.no));
    if (!Number.isInteger(no) || no < 1 || no > 200) return { error: 'Every chapter needs a number between 1 and 200.' };
    if (seen.has(no)) return { error: `Chapter ${no} is listed twice.` };
    seen.add(no);
    const title = str(c?.title, 160);
    if (title.length < 2) return { error: `Chapter ${no} needs a title.` };
    out.push({
      no, title, titleUr: str(c?.titleUr, 160),
      topics: (Array.isArray(c?.topics) ? c.topics : []).map((t) => str(t, 80)).filter(Boolean).slice(0, 30),
      weight: Math.max(0, Math.min(100, Number(c?.weight) || 0)),
      notes: str(c?.notes, 500),
    });
  }
  return { chapters: out.sort((a, b) => a.no - b.no) };
};

exports.createBook = wrap('createBook', async (req, res) => {
  const schoolId = sid(req); const w = who(req); const b = req.body || {};
  const series = str(b.series, 120);
  if (series.length < 2) return bad(res, 400, 'The book series needs a name, such as "Star Edition".');
  const subjectId = oid(b.subjectId);
  if (!subjectId || !(await Subject.exists({ _id: subjectId, schoolId }))) return bad(res, 404, 'Subject not found.');
  const standard = str(b.standard, 20);
  if (!standard) return bad(res, 400, 'Say which class level this book is for.');
  const ch = cleanChapters(b.chapters);
  if (ch.error) return bad(res, 400, ch.error);
  const edition = str(b.edition, 40);
  if (await Textbook.exists({ schoolId, series, edition, subjectId, standard })) return bad(res, 409, 'That series and edition is already recorded for this subject and class level.');
  const pf = cleanPdf(b.pdf, w);
  if (pf.error) return bad(res, 400, pf.error);
  const doc = await Textbook.create({
    schoolId, series, edition, publisher: str(b.publisher, 120), subjectId, standard,
    language: ['en', 'ur', 'both'].includes(b.language) ? b.language : 'en',
    chapters: ch.chapters, pdf: pf.skip ? null : pf.pdf, state: 'Draft', createdById: w.id, createdByName: w.name,
  });
  await audit(req, { action: 'curriculum.book.create', entityType: 'Textbook', entityId: doc._id, schoolId, detail: { series, edition, chapters: ch.chapters.length } });
  res.status(201).json({ book: bookView(doc, true) });
});

exports.updateBook = wrap('updateBook', async (req, res) => {
  const schoolId = sid(req); const b = await loadBook(req, req.params.id);
  if (!b) return bad(res, 404, 'Book not found.');
  const body = req.body || {};
  if (body.series !== undefined) { const v = str(body.series, 120); if (v.length < 2) return bad(res, 400, 'The book series needs a name.'); b.series = v; }
  if (body.edition !== undefined) b.edition = str(body.edition, 40);
  if (body.publisher !== undefined) b.publisher = str(body.publisher, 120);
  if (body.language !== undefined && ['en', 'ur', 'both'].includes(body.language)) b.language = body.language;
  if (body.standard !== undefined) { const v = str(body.standard, 20); if (!v) return bad(res, 400, 'Say which class level this book is for.'); b.standard = v; }
  if (body.pdf !== undefined) {
    const pf = cleanPdf(body.pdf, who(req));
    if (pf.error) return bad(res, 400, pf.error);
    if (!pf.skip) b.pdf = pf.pdf;
  }
  if (body.chapters !== undefined) {
    const ch = cleanChapters(body.chapters);
    if (ch.error) return bad(res, 400, ch.error);
    // a chapter already used by a drafted paper or a tagged question keeps its number
    const gone = (b.chapters || []).map((c) => c.no).filter((no) => !ch.chapters.some((x) => x.no === no));
    if (gone.length) {
      const used = await Item.countDocuments({ schoolId, textbookId: b._id, chapterNo: { $in: gone }, current: true });
      if (used) return bad(res, 409, `Chapter ${gone.join(', ')} still has ${used} question${used === 1 ? '' : 's'} tagged to it. Move those questions first.`);
    }
    b.chapters = ch.chapters;
  }
  await b.save();
  await audit(req, { action: 'curriculum.book.update', entityType: 'Textbook', entityId: b._id, schoolId, detail: { chapters: (b.chapters || []).length, pdf: b.pdf ? b.pdf.name || 'attached' : 'none' } });
  res.json({ book: bookView(b, true) });
});

exports.setBookState = wrap('setBookState', async (req, res) => {
  const schoolId = sid(req); const b = await loadBook(req, req.params.id);
  if (!b) return bad(res, 404, 'Book not found.');
  const want = req.params.action === 'activate' ? 'Active' : 'Retired';
  if (want === 'Active' && !(b.chapters || []).length) return bad(res, 422, 'Add the chapters before putting this book in use.');
  b.state = want; await b.save();
  await audit(req, { action: 'curriculum.book.state', entityType: 'Textbook', entityId: b._id, schoolId, detail: { state: want } });
  res.json({ book: bookView(b, true) });
});

exports.removeBook = wrap('removeBook', async (req, res) => {
  const schoolId = sid(req); const b = await loadBook(req, req.params.id);
  if (!b) return bad(res, 404, 'Book not found.');
  const [papers, items] = await Promise.all([
    Paper.countDocuments({ schoolId, textbookId: b._id }),
    Item.countDocuments({ schoolId, textbookId: b._id, current: true }),
  ]);
  if (papers || items) return bad(res, 409, `This book is in use: ${papers} paper${papers === 1 ? '' : 's'} and ${items} question${items === 1 ? '' : 's'}. Retire it instead of deleting it.`);
  await Coverage.deleteMany({ schoolId, textbookId: b._id });
  await Textbook.deleteOne({ _id: b._id, schoolId });
  await audit(req, { action: 'curriculum.book.delete', entityType: 'Textbook', entityId: b._id, schoolId });
  res.json({ ok: true });
});

/* ───────────────────────── reading a contents page ───────────────────────── */

// A school should not type forty chapter titles by hand. Copy the book's contents page — from the publisher's PDF,
// the back of a printed book, anywhere — and this works out the numbered chapters. Nothing is saved here: the
// chapters come back for the person to look at, change and then save with the book.
exports.readContents = wrap('readContents', async (req, res) => {
  const text = String(req.body?.text || '');
  if (text.trim().length < 5) return bad(res, 400, 'Paste the contents page first.');
  if (text.length > 40000) return bad(res, 413, 'That is longer than a contents page. Paste just the contents, not the whole book.');
  const out = Contents.parseContents(text);
  res.json({
    chapters: out.chapters.map((c) => ({ no: c.no, title: c.title, page: c.page, titleUr: '', topics: [], weight: 0 })),
    unread: out.unread,
    gaps: out.gaps,
    note: out.note,
    reminder: 'Check these against the book before saving. A chapter number that is wrong here will be wrong on every paper built from it.',
  });
});

/* ───────────────────────── what the class has actually been taught ───────────────────────── */

exports.coverage = wrap('coverage', async (req, res) => {
  const schoolId = sid(req); const scope = await S.scopeOf(req);
  const classId = oid(req.query.classId); const subjectId = oid(req.query.subjectId); const textbookId = oid(req.query.textbookId);
  if (!classId || !subjectId || !textbookId) return bad(res, 400, 'Choose the class, the subject and the book.');
  if (!S.covers(scope, classId, subjectId)) return bad(res, 403, 'You do not teach this class and subject.');
  const book = await Textbook.findOne({ _id: textbookId, schoolId });
  if (!book) return bad(res, 404, 'Book not found.');
  const rows = await Coverage.find({ schoolId, classId, subjectId, textbookId });
  const by = new Map(rows.map((r) => [r.chapterNo, r]));
  const tagged = await Item.find({ schoolId, textbookId, current: true, state: 'Active' }).select('chapterNo');
  const bank = tagged.reduce((m, i) => { const k = Number(i.chapterNo); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
  res.json({
    book: bookView(book, true),
    chapters: (book.chapters || []).map((c) => {
      const r = by.get(c.no);
      return {
        no: c.no, title: c.title, titleUr: c.titleUr, topics: c.topics, weight: c.weight,
        status: r?.status || 'planned', onDate: r?.onDate || null, note: r?.note || '', byName: r?.byName || '',
        questionsInBank: bank[c.no] || 0,
      };
    }),
    taught: rows.filter((r) => r.status === 'taught' || r.status === 'partly').map((r) => r.chapterNo).sort((a, b) => a - b),
  });
});

exports.setCoverage = wrap('setCoverage', async (req, res) => {
  const schoolId = sid(req); const w = who(req); const scope = await S.scopeOf(req); const b = req.body || {};
  const classId = oid(b.classId); const subjectId = oid(b.subjectId); const textbookId = oid(b.textbookId);
  const chapterNo = Math.floor(Number(b.chapterNo));
  if (!classId || !subjectId || !textbookId || !Number.isInteger(chapterNo)) return bad(res, 400, 'Choose the class, the subject, the book and the chapter.');
  if (!S.covers(scope, classId, subjectId)) return bad(res, 403, 'You do not teach this class and subject.');
  const status = ['planned', 'partly', 'taught'].includes(b.status) ? b.status : 'taught';
  const book = await Textbook.findOne({ _id: textbookId, schoolId });
  if (!book) return bad(res, 404, 'Book not found.');
  if (!(book.chapters || []).some((c) => c.no === chapterNo)) return bad(res, 404, `This book has no chapter ${chapterNo}.`);
  const existing = await Coverage.findOne({ schoolId, classId, subjectId, textbookId, chapterNo });
  if (existing) {
    existing.status = status; existing.note = str(b.note, 500); existing.byId = w.id; existing.byName = w.name;
    if (b.onDate) existing.onDate = new Date(b.onDate);
    await existing.save();
  } else {
    await Coverage.create({ schoolId, classId, subjectId, textbookId, chapterNo, status, note: str(b.note, 500), onDate: b.onDate ? new Date(b.onDate) : new Date(), byId: w.id, byName: w.name });
  }
  await audit(req, { action: 'curriculum.coverage.set', entityType: 'ChapterCoverage', entityId: textbookId, schoolId, detail: { chapterNo, status } });
  res.json({ ok: true, chapterNo, status });
});

module.exports.bookView = bookView;
module.exports.paperView = paperView;
module.exports.chapterList = chapterList;
