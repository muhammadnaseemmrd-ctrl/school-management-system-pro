// The exam date sheet (E07).
//
// Every piece of one already existed on an Exam row — class, subject, day, start and end time —
// but nothing grouped the papers of one term together, nothing said whether a family was meant to
// see them yet, and no student screen showed them at all: a pupil learned their marks after the
// exam and never the timetable before it. This is that, built on the rows that already drive
// marks entry rather than beside them, so a paper on the date sheet is the paper that gets marked.
const Exam = require('../models/Exam');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const Student = require('../models/Student');
const Parent = require('../models/Parent');
const { audit } = require('../utils/audit');

const str = (v, n = 80) => String(v ?? '').trim().slice(0, n);
const bad = (res, code, message) => res.status(code).json({ message });
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const isTime = (v) => v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ''));
const toMin = (t) => (Number(String(t).slice(0, 2)) * 60) + Number(String(t).slice(3, 5));

const rowView = (e) => ({
  _id: e._id,
  subjectId: e.subjectId?._id || e.subjectId,
  subject: e.subjectId?.name || '',
  date: e.date instanceof Date ? e.date.toISOString().slice(0, 10) : String(e.date || '').slice(0, 10),
  startTime: e.startTime || '', endTime: e.endTime || '',
  room: e.room || '', syllabus: e.syllabus || '',
  totalMarks: e.totalMarks, passingMarks: e.passingMarks,
  published: !!e.published,
});

const sheetOf = async (schoolId, classId, term) => {
  const rows = await Exam.find({ schoolId, classId, term }).populate('subjectId', 'name').sort({ date: 1, startTime: 1 });
  return rows.map(rowView);
};

/* ───────── the office ───────── */

// Which date sheets exist, so the screen can offer them rather than making someone remember.
exports.listTerms = async (req, res) => {
  try {
    const rows = await Exam.find({ schoolId: req.user.schoolId, term: { $ne: '' } }).select('term classId date published');
    const by = new Map();
    for (const e of rows) {
      const k = `${e.term}|${e.classId}`;
      const cur = by.get(k) || { term: e.term, classId: e.classId, papers: 0, published: 0, from: null, to: null };
      cur.papers += 1;
      if (e.published) cur.published += 1;
      const d = e.date instanceof Date ? e.date.toISOString().slice(0, 10) : String(e.date).slice(0, 10);
      if (!cur.from || d < cur.from) cur.from = d;
      if (!cur.to || d > cur.to) cur.to = d;
      by.set(k, cur);
    }
    const classes = await Class.find({ schoolId: req.user.schoolId }).select('standard division');
    const name = new Map(classes.map((c) => [String(c._id), `${c.standard}-${c.division}`]));
    res.json({
      sheets: [...by.values()]
        .map((s) => ({ ...s, className: name.get(String(s.classId)) || '', state: s.published === s.papers ? 'Published' : s.published ? 'Part published' : 'Draft' }))
        .sort((a, b) => (b.from || '').localeCompare(a.from || '') || a.className.localeCompare(b.className)),
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.getSheet = async (req, res) => {
  try {
    const { classId, term } = req.query;
    if (!classId || !term) return bad(res, 400, 'Choose a class and name the exam.');
    res.json({ rows: await sheetOf(req.user.schoolId, classId, str(term, 60)) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

// Save the whole sheet at once. A date sheet is written as a table — every subject, one row each —
// so it is saved as a table too: the rows sent become the sheet, and a row taken off the screen is
// taken off the sheet. A paper that already has marks against it is never silently deleted.
exports.saveSheet = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const b = req.body || {};
    const classId = b.classId;
    const term = str(b.term, 60);
    if (!classId || !term) return bad(res, 400, 'Choose a class and name the exam, for example "First Term 2026".');
    const cls = await Class.findOne({ _id: classId, schoolId });
    if (!cls) return bad(res, 404, 'That class is not in this school.');

    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (!rows.length) return bad(res, 400, 'A date sheet needs at least one paper on it.');
    if (rows.length > 40) return bad(res, 400, 'A date sheet holds up to 40 papers.');

    const subjects = await Subject.find({ schoolId }).select('name');
    const known = new Set(subjects.map((s) => String(s._id)));
    const clean = [];
    for (const r of rows) {
      if (!known.has(String(r.subjectId))) return bad(res, 400, 'One of those subjects is not in this school.');
      if (!isDay(r.date)) return bad(res, 400, 'Every paper needs a date.');
      if (!isTime(r.startTime || '') || !isTime(r.endTime || '')) return bad(res, 400, 'Times are written as 09:30.');
      if (r.startTime && r.endTime && toMin(r.endTime) <= toMin(r.startTime)) return bad(res, 400, `The ${r.date} paper ends before it starts.`);
      clean.push({
        subjectId: r.subjectId, date: r.date, startTime: r.startTime || '', endTime: r.endTime || '',
        room: str(r.room, 40), syllabus: str(r.syllabus, 400),
        totalMarks: Math.max(1, Math.min(1000, Number(r.totalMarks) || 100)),
        passingMarks: Math.max(0, Math.min(1000, Number(r.passingMarks) ?? 35)),
      });
    }

    // Two papers for one class at the same time on the same day is a mistake nobody catches by
    // eye on a table of fifteen rows, and it is the one mistake a date sheet must not have.
    const byDay = new Map();
    for (const r of clean) {
      if (!r.startTime) continue;
      const list = byDay.get(r.date) || [];
      for (const other of list) {
        const aEnd = r.endTime ? toMin(r.endTime) : toMin(r.startTime) + 1;
        const bEnd = other.endTime ? toMin(other.endTime) : toMin(other.startTime) + 1;
        if (toMin(r.startTime) < bEnd && toMin(other.startTime) < aEnd) {
          return bad(res, 409, `Two papers clash on ${r.date}. This class cannot sit both at once.`);
        }
      }
      list.push(r); byDay.set(r.date, list);
    }

    const existing = await Exam.find({ schoolId, classId, term });
    const keep = new Map(existing.map((e) => [String(e.subjectId), e]));
    const sent = new Set(clean.map((r) => String(r.subjectId)));

    for (const [subId, row] of keep) {
      if (sent.has(subId)) continue;
      const Mark = require('../models/Marks');
      const marked = await Mark.countDocuments({ schoolId, examId: row._id });
      if (marked) return bad(res, 409, 'A paper with marks already entered cannot be taken off the date sheet. Enter the marks screen to deal with it first.');
      await Exam.deleteOne({ _id: row._id });
    }

    const out = [];
    for (const r of clean) {
      const was = keep.get(String(r.subjectId));
      if (was) {
        Object.assign(was, r, { name: term });
        await was.save();
        out.push(was);
      } else {
        out.push(await Exam.create({ schoolId, classId, term, name: term, ...r }));
      }
    }
    await audit(req, { action: 'datesheet.save', entityType: 'Exam', entityId: String(classId), schoolId, detail: { term, papers: out.length } });
    res.json({ rows: await sheetOf(schoolId, classId, term) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

// Show it to the school, or take it back. A draft changes several times before it is right, and a
// family reading a draft turns up on the wrong day.
exports.publish = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const { classId, term } = req.body || {};
    const on = req.body?.published !== false;
    if (!classId || !term) return bad(res, 400, 'Choose a class and name the exam.');
    const rows = await Exam.find({ schoolId, classId, term: str(term, 60) });
    if (!rows.length) return bad(res, 404, 'There is no date sheet for that class and exam.');
    if (on) {
      const missing = rows.filter((r) => !r.date || !r.startTime);
      if (missing.length) return bad(res, 422, `${missing.length} paper${missing.length === 1 ? ' has' : 's have'} no date or no start time yet. Finish those before showing it to the school.`);
    }
    for (const r of rows) {
      r.published = on;
      r.publishedAt = on ? new Date() : null;
      r.publishedByName = on ? (req.actorName || '') : '';
      await r.save();
    }
    await audit(req, { action: on ? 'datesheet.publish' : 'datesheet.unpublish', entityType: 'Exam', entityId: String(classId), schoolId, detail: { term, papers: rows.length } });
    res.json({ rows: await sheetOf(schoolId, classId, str(term, 60)), published: on });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

/* ───────── the family ───────── */

// What a student or a parent sees: the published sheets for their own class, and nothing else.
exports.mine = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    let classIds = [];
    let who = [];
    if (req.user.role === 'student') {
      const s = await Student.findOne({ _id: req.user.userId, schoolId }).select('classId name');
      if (s?.classId) { classIds = [s.classId]; who = [{ classId: s.classId, name: s.name }]; }
    } else if (req.user.role === 'parent') {
      const p = await Parent.findOne({ _id: req.user.userId, schoolId }).select('children');
      const kids = await Student.find({ schoolId, _id: { $in: (p?.children || []) } }).select('classId name');
      classIds = kids.map((k) => k.classId).filter(Boolean);
      who = kids.map((k) => ({ classId: k.classId, name: k.name }));
    }
    if (!classIds.length) return res.json({ sheets: [] });

    const rows = await Exam.find({ schoolId, classId: { $in: classIds }, published: true, term: { $ne: '' } })
      .populate('subjectId', 'name').sort({ date: 1, startTime: 1 });
    const classes = await Class.find({ schoolId, _id: { $in: classIds } }).select('standard division');
    const name = new Map(classes.map((c) => [String(c._id), `${c.standard}-${c.division}`]));

    const by = new Map();
    for (const e of rows) {
      const k = `${e.term}|${e.classId}`;
      if (!by.has(k)) {
        by.set(k, {
          term: e.term,
          className: name.get(String(e.classId)) || '',
          // Whose sheet this is, so a parent with two children knows which one to read.
          forNames: who.filter((w) => String(w.classId) === String(e.classId)).map((w) => w.name),
          rows: [],
        });
      }
      by.get(k).rows.push(rowView(e));
    }
    res.json({ sheets: [...by.values()] });
  } catch (e) { res.status(500).json({ message: e.message }); }
};
