// Children who need more than the usual: what they need, what the school does about it, and what the school has.
//
// The rule that shapes every route here: a need is private and an adjustment is not. Whoever teaches a child is
// told what to do differently and is not told the diagnosis. The few people named on the plan see the whole of it,
// and only once the family has agreed. A plan with no recorded consent cannot be made active at all.

const mongoose = require('../lib/pgdoc');
const SupportPlan = require('../models/SupportPlan');
const SchoolFacilities = require('../models/SchoolFacilities');
const Student = require('../models/Student');
const Class = require('../models/Class');
const AssessAccess = require('../models/AssessAccess');
const { audit } = require('../utils/audit');
const { notify } = require('../utils/notify');
const C = require('../utils/support/catalogue');

const oid = (v) => { try { return v && mongoose.Types.ObjectId.isValid(String(v)) ? new mongoose.Types.ObjectId(String(v)) : null; } catch (e) { return null; } };
const sid = (req) => oid(req.user.schoolId);
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const bad = (res, s, message, extra) => res.status(s).json({ message, ...(extra || {}) });
const wrap = (label, fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) { console.error(`support ${label}:`, e); if (!res.headersSent) res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
};

const isAdmin = (req) => req.user.role === 'admin';
const onTeam = (plan, req) => (plan.team || []).some((m) => String(m.id) === String(req.user.userId));

// The whole plan, needs and all. Only for the people who are entitled to it.
const fullView = (p) => ({
  id: p._id, studentId: p.studentId, studentName: p.studentName, state: p.state,
  needs: p.needs, needLabels: (p.needs || []).map((n) => C.NEED.get(n)?.label || n),
  summary: p.summary, diagnosisNote: p.diagnosisNote,
  consentGiven: p.consentGiven, consentNote: p.consentNote,
  adjustments: (p.adjustments || []).map((a) => ({ ...(a.toObject ? a.toObject() : a), label: C.ADJ.get(a.id)?.label || a.id, cat: C.ADJ.get(a.id)?.cat || 'other' })),
  classroomNote: p.classroomNote, goals: p.goals, team: p.team,
  startedOn: p.startedOn, reviewOn: p.reviewOn, closedOn: p.closedOn, closedReason: p.closedReason,
  createdByName: p.createdByName, updatedByName: p.updatedByName, updatedAt: p.updatedAt,
});

// What a class teacher gets: what to do, never why. This is the shape that travels around the school.
const teachingView = (p) => ({
  id: p._id, studentId: p.studentId, studentName: p.studentName, state: p.state,
  adjustments: (p.adjustments || []).map((a) => ({ id: a.id, label: C.ADJ.get(a.id)?.label || a.id, cat: C.ADJ.get(a.id)?.cat || 'other', detail: a.detail, inExams: a.inExams })),
  classroomNote: p.classroomNote,
  reviewOn: p.reviewOn,
  note: 'This says what to do differently. Why is private to the family and the people named on the plan.',
});

/* ───────────────────────── the catalogue ───────────────────────── */

exports.meta = wrap('meta', async (req, res) => {
  res.json({ ...C.catalogue(), canSeeNeeds: isAdmin(req) });
});

exports.suggest = wrap('suggest', async (req, res) => {
  const needs = String(req.query.needs || '').split(',').map((x) => x.trim()).filter((x) => C.NEED.has(x));
  res.json({
    needs,
    suggested: C.suggestFor(needs).map((id) => ({ id, label: C.ADJ.get(id).label, cat: C.ADJ.get(id).cat })),
    note: 'A starting point only. The people who know the child decide what actually helps.',
  });
});

/* ───────────────────────── plans ───────────────────────── */

exports.list = wrap('list', async (req, res) => {
  const schoolId = sid(req);
  const q = { schoolId };
  if (['Draft', 'Active', 'Review', 'Closed'].includes(req.query.state)) q.state = req.query.state;
  const rows = await SupportPlan.find(q).sort({ state: 1, reviewOn: 1 }).limit(500);
  const due = rows.filter((p) => p.state === 'Active' && p.reviewOn && new Date(p.reviewOn) <= new Date());

  if (isAdmin(req)) {
    return res.json({
      plans: rows.map(fullView),
      dueForReview: due.length,
      counts: C.NEEDS.map((n) => ({ id: n.id, label: n.label, count: rows.filter((p) => (p.needs || []).includes(n.id) && p.state !== 'Closed').length })).filter((x) => x.count),
    });
  }
  // a teacher sees the children they teach, and only what to do for them
  const classes = await Class.find({ schoolId, $or: [{ classTeacherId: oid(req.user.userId) }, { 'subjects.teacherId': oid(req.user.userId) }] }).select('_id');
  const ids = new Set(classes.map((c) => String(c._id)));
  const mine = await Student.find({ schoolId, classId: { $in: [...ids].map(oid) } }).select('_id');
  const mineIds = new Set(mine.map((m) => String(m._id)));
  res.json({
    plans: rows.filter((p) => p.state !== 'Closed' && (mineIds.has(String(p.studentId)) || onTeam(p, req))).map(teachingView),
    dueForReview: 0,
    note: 'The children you teach who need something done differently.',
  });
});

exports.get = wrap('get', async (req, res) => {
  const p = await SupportPlan.findOne({ _id: oid(req.params.id), schoolId: sid(req) });
  if (!p) return bad(res, 404, 'No support plan there.');
  if (isAdmin(req) || onTeam(p, req)) return res.json({ plan: fullView(p), full: true });
  res.json({ plan: teachingView(p), full: false });
});

exports.upsert = wrap('upsert', async (req, res) => {
  const schoolId = sid(req); const b = req.body || {};
  const studentId = oid(b.studentId);
  if (!studentId) return bad(res, 400, 'Choose the child.');
  const st = await Student.findOne({ _id: studentId, schoolId }).select('name fullName');
  if (!st) return bad(res, 404, 'Child not found.');

  const needs = (Array.isArray(b.needs) ? b.needs : []).filter((n) => C.NEED.has(n));
  const adjustments = (Array.isArray(b.adjustments) ? b.adjustments : [])
    .filter((a) => C.ADJ.has(a?.id))
    .slice(0, 40)
    .map((a) => ({ id: a.id, detail: txt(a.detail, 200), inExams: C.EXAM_ADJUSTMENTS.includes(a.id) && a.inExams !== false, addedByName: req.actorName || '' }));

  let p = await SupportPlan.findOne({ schoolId, studentId });
  if (!p) p = new SupportPlan({ schoolId, studentId, createdByName: req.actorName || '' });
  p.studentName = st.fullName || st.name || '';

  // Only what was actually sent is changed. A plan holds a family's private account of their child, and somebody
  // moving a review date must not wipe it by leaving the field out of the form they submitted. Sending an empty
  // string still clears a field, so there is a way to delete on purpose.
  if (b.needs !== undefined) p.needs = needs;
  if (b.summary !== undefined) p.summary = txt(b.summary, 1000);
  if (b.diagnosisNote !== undefined) p.diagnosisNote = txt(b.diagnosisNote, 1000);
  if (b.adjustments !== undefined) p.adjustments = adjustments;
  if (b.classroomNote !== undefined) p.classroomNote = txt(b.classroomNote, 600);
  if (b.reviewOn !== undefined) p.reviewOn = b.reviewOn ? new Date(b.reviewOn) : null;
  if (b.consentGiven !== undefined) { p.consentGiven = !!b.consentGiven; p.consentNote = txt(b.consentNote, 300); }
  if (Array.isArray(b.team)) p.team = b.team.slice(0, 20).map((m) => ({ id: oid(m.id), role: txt(m.role, 20), name: txt(m.name, 120), part: txt(m.part, 120) })).filter((m) => m.id);
  p.updatedByName = req.actorName || '';
  await p.save();
  await audit(req, { action: 'support.plan.save', entityType: 'SupportPlan', entityId: p._id, schoolId, detail: { needs: needs.length, adjustments: adjustments.length } });
  res.status(201).json({ plan: fullView(p) });
});

exports.setState = wrap('setState', async (req, res) => {
  const schoolId = sid(req);
  const p = await SupportPlan.findOne({ _id: oid(req.params.id), schoolId });
  if (!p) return bad(res, 404, 'No support plan there.');
  const want = { activate: 'Active', review: 'Review', close: 'Closed', draft: 'Draft' }[String(req.params.action)];
  if (!want) return bad(res, 400, 'Choose activate, review, close or draft.');

  if (want === 'Active') {
    // the family's agreement is what makes a plan real, so it is checked rather than assumed
    if (!p.consentGiven) return bad(res, 422, 'Record the family’s agreement before this plan starts. A plan about a child without their family’s say-so is not a plan.', { code: 'NEEDS_CONSENT' });
    if (!(p.adjustments || []).length) return bad(res, 422, 'Add at least one thing the school will do differently.');
    if (!p.reviewOn) return bad(res, 422, 'Set a date to look at this again. A plan nobody revisits stops being true.');
  }
  if (want === 'Closed') {
    const why = txt(req.body?.reason, 300);
    if (why.length < 5) return bad(res, 400, 'Say why this plan is being closed.');
    p.closedReason = why; p.closedOn = new Date();
  }
  p.state = want; p.updatedByName = req.actorName || '';
  await p.save();

  if (want === 'Active') {
    // tell the people who have to do something about it, without telling them why
    const st = await Student.findOne({ _id: p.studentId, schoolId }).select('classId');
    const cls = st?.classId ? await Class.findOne({ _id: st.classId, schoolId }).select('classTeacherId') : null;
    if (cls?.classTeacherId) {
      await notify({
        schoolId, recipients: [{ id: cls.classTeacherId, role: 'teacher' }],
        title: `${p.studentName} has a support plan`,
        body: `${(p.adjustments || []).length} thing${(p.adjustments || []).length === 1 ? '' : 's'} to do differently. Open Support plans to read them. The reason is private.`,
        link: '#/inclusion', key: `support:${p._id}`,
      }).catch(() => {});
    }
  }
  await audit(req, { action: `support.plan.${req.params.action}`, entityType: 'SupportPlan', entityId: p._id, schoolId });
  res.json({ plan: fullView(p) });
});

// Goals are kept apart from the rest so a teacher can record progress without reopening the whole plan.
exports.goal = wrap('goal', async (req, res) => {
  const schoolId = sid(req);
  const p = await SupportPlan.findOne({ _id: oid(req.params.id), schoolId });
  if (!p) return bad(res, 404, 'No support plan there.');
  if (!isAdmin(req) && !onTeam(p, req)) return bad(res, 403, 'Only the people named on this plan can change its goals.');
  const b = req.body || {};
  if (b.goalId) {
    const g = (p.goals || []).find((x) => String(x._id) === String(b.goalId));
    if (!g) return bad(res, 404, 'No such goal.');
    if (b.text !== undefined) g.text = txt(b.text, 300);
    if (['working', 'met', 'dropped'].includes(b.state)) g.state = b.state;
    if (b.note !== undefined) g.note = txt(b.note, 300);
    if (b.by !== undefined) g.by = b.by ? new Date(b.by) : null;
    g.updatedAt = new Date();
  } else {
    const text = txt(b.text, 300);
    if (text.length < 5) return bad(res, 400, 'Write what the child is working towards.');
    if ((p.goals || []).length >= 20) return bad(res, 409, 'That is plenty of goals. Close one before adding another.');
    p.goals.push({ text, by: b.by ? new Date(b.by) : null, state: 'working', note: txt(b.note, 300) });
  }
  p.updatedByName = req.actorName || '';
  await p.save();
  await audit(req, { action: 'support.goal', entityType: 'SupportPlan', entityId: p._id, schoolId });
  res.json({ plan: fullView(p) });
});

// The adjustments an exam officer must honour, carried into the exam access arrangements so they are not left in
// a document nobody opens on the day.
exports.toExams = wrap('toExams', async (req, res) => {
  const schoolId = sid(req);
  const p = await SupportPlan.findOne({ _id: oid(req.params.id), schoolId });
  if (!p) return bad(res, 404, 'No support plan there.');
  if (p.state !== 'Active') return bad(res, 422, 'Only an active plan goes to the exam officer.');
  const forExams = (p.adjustments || []).filter((a) => a.inExams && C.EXAM_ADJUSTMENTS.includes(a.id));
  if (!forExams.length) return bad(res, 422, 'Nothing on this plan changes how a paper is sat.');

  // One standing arrangement per child rather than one per adjustment, because that is how an exam officer thinks
  // about it: this child, this room, this much longer. The flags the exam screens already read are set from the
  // plan, so nobody has to translate a document into settings on the morning of the paper.
  const has = (id) => forExams.find((a) => a.id === id);
  const time = has('extra-time');
  const pct = time ? Math.min(100, Math.max(5, parseInt(String(time.detail).replace(/[^0-9]/g, ''), 10) || 25)) : 0;

  const reason = forExams.map((a) => {
    const label = C.ADJ.get(a.id)?.label || a.id;
    return a.detail ? `${label} (${a.detail})` : label;
  }).join('; ').slice(0, 400);

  const existing = await AssessAccess.findOne({ schoolId, studentId: p.studentId, mode: 'access', assessmentId: null, status: { $in: ['Requested', 'Active'] } });
  const fields = {
    extraTimePct: pct,
    largeText: !!(has('large-print') || has('braille') || has('magnifier')),
    readAloud: !!(has('read-aloud') || has('sign-support')),
    separateSitting: !!(has('separate-room') || has('scribe') || has('typed')),
    reason,
  };

  if (existing) {
    const same = existing.reason === reason && existing.extraTimePct === fields.extraTimePct
      && existing.largeText === fields.largeText && existing.readAloud === fields.readAloud && existing.separateSitting === fields.separateSitting;
    if (same) return res.json({ sent: false, arrangement: { id: existing._id, status: existing.status }, note: 'The exam officer already has exactly this. Nothing was sent again.' });
    // a change has to be looked at afresh, so it goes back to Requested rather than quietly altering a live one
    Object.assign(existing, fields, { status: 'Requested', requestedByName: req.actorName || '', decidedByName: '', decidedAt: null, decisionNote: '' });
    await existing.save();
    await audit(req, { action: 'support.toExams.update', entityType: 'SupportPlan', entityId: p._id, schoolId, detail: { arrangement: String(existing._id) } });
    return res.json({ sent: true, arrangement: { id: existing._id, status: 'Requested' }, note: 'The arrangement changed, so it has gone back to the exam officer to approve again. The old one is not in force.' });
  }

  const row = await AssessAccess.create({
    schoolId, studentId: p.studentId, mode: 'access', status: 'Requested',
    ...fields, requestedById: oid(req.user.userId), requestedByName: req.actorName || '', requestedByRole: req.user.role,
  });
  await audit(req, { action: 'support.toExams', entityType: 'SupportPlan', entityId: p._id, schoolId, detail: { arrangement: String(row._id) } });
  res.status(201).json({
    sent: true,
    arrangement: { id: row._id, status: 'Requested', extraTimePct: pct, largeText: fields.largeText, readAloud: fields.readAloud, separateSitting: fields.separateSitting },
    note: 'Sent to the exam officer to approve. Nothing is in force until they do.',
  });
});

/* ───────────────────────── what the school itself offers ───────────────────────── */

exports.facilities = wrap('facilities', async (req, res) => {
  const schoolId = sid(req);
  const f = (await SchoolFacilities.findOne({ schoolId })) || { has: [], notes: {}, statement: '', showToFamilies: false };
  res.json({
    facilities: C.FACILITIES,
    has: f.has || [],
    notes: f.notes || {},
    statement: f.statement || '',
    contact: { name: f.contactName || '', email: f.contactEmail || '', phone: f.contactPhone || '' },
    showToFamilies: !!f.showToFamilies,
    updatedByName: f.updatedByName || '',
    note: 'Record only what the school genuinely has. A family deciding where to send a child deserves an honest answer, and admissions will quote this back to them.',
  });
});

exports.setFacilities = wrap('setFacilities', async (req, res) => {
  const schoolId = sid(req); const b = req.body || {};
  const has = (Array.isArray(b.has) ? b.has : []).filter((x) => C.FAC.has(x));
  const notes = {};
  for (const [k, v] of Object.entries(b.notes || {})) if (C.FAC.has(k)) notes[k] = txt(v, 200);
  const f = (await SchoolFacilities.findOne({ schoolId })) || new SchoolFacilities({ schoolId });
  f.has = has; f.notes = notes;
  f.statement = txt(b.statement, 2000);
  f.contactName = txt(b.contactName, 120); f.contactEmail = txt(b.contactEmail, 160); f.contactPhone = txt(b.contactPhone, 40);
  f.showToFamilies = !!b.showToFamilies;
  f.updatedByName = req.actorName || '';
  await f.save();
  await audit(req, { action: 'support.facilities.save', entityType: 'SchoolFacilities', entityId: f._id, schoolId, detail: { count: has.length } });
  res.json({ has: f.has, notes: f.notes, statement: f.statement, showToFamilies: f.showToFamilies });
});

// What a family is shown, if the school has chosen to show it.
exports.forFamilies = wrap('forFamilies', async (req, res) => {
  const schoolId = sid(req);
  const f = await SchoolFacilities.findOne({ schoolId });
  if (!f || !f.showToFamilies) return res.json({ shown: false, note: 'This school has not published what it can offer. Ask the office.' });
  res.json({
    shown: true,
    statement: f.statement,
    has: (f.has || []).map((id) => ({ id, label: C.FAC.get(id)?.label || id, note: (f.notes || {})[id] || '' })),
    missing: C.FACILITIES.filter((x) => !(f.has || []).includes(x.id)).map((x) => ({ id: x.id, label: x.label })),
    contact: { name: f.contactName, email: f.contactEmail, phone: f.contactPhone },
    note: 'What this school has, and what it does not. Ask the office about anything you need that is not on the list.',
  });
});
