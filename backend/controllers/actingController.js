// A director using a school account, and the tray where the account's owner decides what to keep.
//
// The person whose account it is holds every card here. They are told the moment it starts, they can end it
// themselves, nothing the director changed is real until they say so, and care and safeguarding never open at all.

const mongoose = require('../lib/pgdoc');
const ActingSession = require('../models/ActingSession');
const PendingChange = require('../models/PendingChange');
const School = require('../models/School');
const User = require('../models/User');
const Teacher = require('../models/Teacher');
const { generateAccessToken } = require('../utils/jwt');
const { audit } = require('../utils/audit');
const { notify } = require('../utils/notify');
const A = require('../utils/acting/session');
const G = require('../utils/acting/guard');

const oid = (v) => { try { return v && mongoose.Types.ObjectId.isValid(String(v)) ? new mongoose.Types.ObjectId(String(v)) : null; } catch (e) { return null; } };
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const bad = (res, s, message, extra) => res.status(s).json({ message, ...(extra || {}) });
const wrap = (label, fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) { console.error(`acting ${label}:`, e); if (!res.headersSent) res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
};

// Only these can be acted as. A director acting as another director, or as the platform owner, is not a thing.
const ACTABLE = { admin: User, teacher: Teacher };

const sessionView = (s) => ({
  id: s._id, schoolId: s.schoolId, userId: s.userId, userRole: s.userRole, userName: s.userName,
  directorName: s.directorName, reason: s.reason, startedAt: s.startedAt, endedAt: s.endedAt, endedBy: s.endedBy,
  reads: s.reads, blockedReads: s.blockedReads, changes: s.changes,
});
const changeView = (c) => ({
  id: c._id, summary: c.summary, area: c.area, method: c.method, path: c.path, body: c.body,
  directorName: c.directorName, state: c.state, createdAt: c.createdAt,
  decidedAt: c.decidedAt, decidedByName: c.decidedByName, rejectReason: c.rejectReason,
  resultStatus: c.resultStatus, resultMessage: c.resultMessage,
});

/* ───────────────────────── the director's side ───────────────────────── */

// Who in this school the director may use the account of.
exports.whoCanBeUsed = wrap('whoCanBeUsed', async (req, res) => {
  const schoolId = oid(req.params.schoolId);
  const school = schoolId ? await School.findOne({ _id: schoolId }).select('name organizationId') : null;
  if (!school || String(school.organizationId) !== String(req.organization._id)) return bad(res, 404, 'That school is not in your group.');

  const [admins, teachers] = await Promise.all([
    User.find({ schoolId, role: 'admin', isActive: true }).select('name email').limit(100),
    Teacher.find({ schoolId, isActive: true }).select('name email').limit(300),
  ]);
  const open = await ActingSession.find({ schoolId, endedAt: null }).select('userId');
  const busy = new Set(open.map((o) => String(o.userId)));
  res.json({
    schoolName: school.name,
    people: [
      ...admins.map((u) => ({ id: u._id, name: u.name, email: u.email, role: 'admin', inUse: busy.has(String(u._id)) })),
      ...teachers.map((t) => ({ id: t._id, name: t.name, email: t.email, role: 'teacher', inUse: busy.has(String(t._id)) })),
    ],
    note: 'Nothing you change while using an account happens until that person approves it. Care records and safeguarding stay closed to you throughout, and they are told you are there.',
  });
});

exports.start = wrap('start', async (req, res) => {
  const b = req.body || {};
  const schoolId = oid(b.schoolId); const userId = oid(b.userId);
  const role = String(b.role || '');
  if (!schoolId || !userId || !ACTABLE[role]) return bad(res, 400, 'Choose the school, the person and whether they are an administrator or a teacher.');
  const reason = txt(b.reason, 300);
  if (reason.length < 10) return bad(res, 400, 'Say why you need to use this account. The person whose account it is will see this.');

  const school = await School.findOne({ _id: schoolId }).select('name organizationId isActive');
  if (!school || String(school.organizationId) !== String(req.organization._id)) return bad(res, 404, 'That school is not in your group.');
  if (school.isActive === false) return bad(res, 409, 'That school is closed.');

  const person = await ACTABLE[role].findOne({ _id: userId, schoolId }).select('name isActive');
  if (!person || person.isActive === false) return bad(res, 404, 'That person was not found at this school.');

  const already = await ActingSession.findOne({ schoolId, userId, endedAt: null });
  if (already) return bad(res, 409, 'Somebody from the group office is already using that account.');

  const session = await ActingSession.create({
    organizationId: req.organization._id, schoolId, directorId: oid(req.user.userId), directorName: req.director?.name || 'Group office',
    userId, userRole: role, userName: person.name || '', reason,
  });

  // the person is told now, not afterwards
  await notify({
    schoolId,
    recipients: [{ id: userId, role }],
    title: `${session.directorName} from the group office is using your account`,
    body: `Reason given: ${reason}. Nothing they change will happen until you approve it, under Changes to approve. You can end this at any time.`,
    link: '#/pendingChanges',
    key: `acting:${session._id}`,
    urgent: true,
  }).catch(() => {});

  await audit(req, { action: 'acting.start', entityType: 'ActingSession', entityId: session._id, schoolId, detail: { userId: String(userId), role, reason } });

  res.status(201).json({
    session: sessionView(session),
    token: generateAccessToken(String(userId), String(schoolId), role, { actingAs: { directorId: String(session.directorId), directorName: session.directorName, sessionId: String(session._id) } }),
    note: `You are now using ${person.name}'s account. Everything you change is held for them to approve. Care records and safeguarding are closed to you. ${person.name} has been told.`,
  });
});

exports.stop = wrap('stop', async (req, res) => {
  const acting = req.user.actingAs || {};
  const id = oid(req.params.id) || oid(acting.sessionId);
  // The account's owner names no session: they have at most one open on their own account, and that is the one
  // they mean. The director names one, because they may have several open across the group.
  const s = id
    ? await ActingSession.findById(id)
    : await ActingSession.findOne({ userId: oid(req.user.userId), schoolId: oid(req.user.schoolId), endedAt: null }).sort({ startedAt: -1 });
  if (!s || s.endedAt) return bad(res, 404, 'There is no open session to end.');

  const asDirector = String(s.directorId) === String(req.user.userId) || String(acting.directorId) === String(s.directorId);
  const asOwner = String(s.userId) === String(req.user.userId);
  if (!asDirector && !asOwner) return bad(res, 403, 'That session is not yours to end.');

  s.endedAt = new Date(); s.endedBy = asOwner && !acting.sessionId ? 'user' : 'director';
  await s.save();
  const waiting = await PendingChange.countDocuments({ sessionId: s._id, state: 'waiting' });
  await audit(req, { action: 'acting.stop', entityType: 'ActingSession', entityId: s._id, schoolId: s.schoolId, detail: { endedBy: s.endedBy, waiting } });
  res.json({ ok: true, session: sessionView(s), waiting, note: waiting ? `${waiting} change${waiting === 1 ? '' : 's'} still waiting for ${s.userName || 'the account’s owner'}.` : 'Nothing was left waiting.' });
});

/* ───────────────────────── the account owner's tray ───────────────────────── */

exports.myTray = wrap('myTray', async (req, res) => {
  const schoolId = oid(req.user.schoolId); const userId = oid(req.user.userId);
  const state = ['waiting', 'approved', 'rejected', 'failed'].includes(req.query.state) ? req.query.state : null;
  const q = { schoolId, userId, ...(state ? { state } : {}) };
  const [rows, waiting, sessions] = await Promise.all([
    PendingChange.find(q).sort({ createdAt: -1 }).limit(200),
    PendingChange.countDocuments({ schoolId, userId, state: 'waiting' }),
    ActingSession.find({ schoolId, userId }).sort({ startedAt: -1 }).limit(20),
  ]);
  res.json({
    changes: rows.map(changeView),
    waiting,
    openNow: sessions.filter((s) => !s.endedAt).map(sessionView),
    history: sessions.map(sessionView),
    note: 'These are changes somebody from the group office made while using your account. None of them has happened. Approving one puts it through as if you had done it yourself.',
  });
});

exports.approve = wrap('approve', async (req, res) => {
  const c = await PendingChange.findOne({ _id: oid(req.params.id), schoolId: oid(req.user.schoolId) });
  if (!c) return bad(res, 404, 'That change was not found.');
  if (String(c.userId) !== String(req.user.userId)) return bad(res, 403, 'Only the person whose account was used can approve this.');
  if (req.user.actingAs) return bad(res, 403, 'A change cannot be approved from inside the session that made it.');
  if (c.state !== 'waiting') return bad(res, 409, `That change was already ${c.state}.`);

  // claim it first, so two taps cannot put the same change through twice
  const claim = await PendingChange.updateOne({ _id: c._id, state: 'waiting' }, { $set: { state: 'approved', decidedAt: new Date(), decidedByName: req.actorName || '' } });
  if (!claim.matchedCount) return bad(res, 409, 'That change was just decided somewhere else.');

  const out = await A.replay(c, A.baseFrom(req));
  await PendingChange.updateOne({ _id: c._id }, { $set: { state: out.ok ? 'approved' : 'failed', resultStatus: out.status, resultMessage: out.message } });
  await audit(req, { action: out.ok ? 'acting.change.approve' : 'acting.change.failed', entityType: 'PendingChange', entityId: c._id, schoolId: c.schoolId, detail: { summary: c.summary, status: out.status } });

  const fresh = await PendingChange.findById(c._id);
  res.status(out.ok ? 200 : 422).json({
    change: changeView(fresh),
    ok: out.ok,
    message: out.ok ? 'Done — that change has been made.' : `It was approved but could not be put through. ${out.message}`,
  });
});

exports.reject = wrap('reject', async (req, res) => {
  const c = await PendingChange.findOne({ _id: oid(req.params.id), schoolId: oid(req.user.schoolId) });
  if (!c) return bad(res, 404, 'That change was not found.');
  if (String(c.userId) !== String(req.user.userId)) return bad(res, 403, 'Only the person whose account was used can decide this.');
  if (req.user.actingAs) return bad(res, 403, 'A change cannot be rejected from inside the session that made it.');
  if (c.state !== 'waiting') return bad(res, 409, `That change was already ${c.state}.`);
  const reason = txt(req.body?.reason, 300);

  const claim = await PendingChange.updateOne({ _id: c._id, state: 'waiting' }, { $set: { state: 'rejected', decidedAt: new Date(), decidedByName: req.actorName || '', rejectReason: reason } });
  if (!claim.matchedCount) return bad(res, 409, 'That change was just decided somewhere else.');
  await audit(req, { action: 'acting.change.reject', entityType: 'PendingChange', entityId: c._id, schoolId: c.schoolId, detail: { summary: c.summary, reason } });
  res.json({ ok: true, message: 'Rejected. Nothing was changed.' });
});

// Approve or reject everything waiting, for somebody who trusts the lot or none of it.
exports.decideAll = wrap('decideAll', async (req, res) => {
  if (req.user.actingAs) return bad(res, 403, 'Changes cannot be decided from inside the session that made them.');
  const want = String(req.body?.decision || '');
  if (!['approve', 'reject'].includes(want)) return bad(res, 400, 'Say whether to approve or reject them.');
  const rows = await PendingChange.find({ schoolId: oid(req.user.schoolId), userId: oid(req.user.userId), state: 'waiting' }).sort({ createdAt: 1 }).limit(50);
  if (!rows.length) return bad(res, 404, 'There is nothing waiting.');

  const done = [];
  for (const c of rows) {
    const claim = await PendingChange.updateOne({ _id: c._id, state: 'waiting' }, { $set: { state: want === 'approve' ? 'approved' : 'rejected', decidedAt: new Date(), decidedByName: req.actorName || '', rejectReason: want === 'reject' ? txt(req.body?.reason, 300) : '' } });
    if (!claim.matchedCount) continue;
    if (want === 'reject') { done.push({ id: c._id, ok: true }); continue; }
    const out = await A.replay(c, A.baseFrom(req));   // in order, because one change often depends on the one before
    await PendingChange.updateOne({ _id: c._id }, { $set: { state: out.ok ? 'approved' : 'failed', resultStatus: out.status, resultMessage: out.message } });
    done.push({ id: c._id, ok: out.ok, message: out.message });
  }
  const failed = done.filter((d) => !d.ok).length;
  await audit(req, { action: `acting.change.${want}.all`, entityType: 'PendingChange', schoolId: oid(req.user.schoolId), detail: { count: done.length, failed } });
  res.json({ done: done.length, failed, message: want === 'reject' ? `${done.length} rejected. Nothing was changed.` : failed ? `${done.length - failed} went through; ${failed} could not and are marked so.` : `All ${done.length} went through.` });
});

/* ───────────────────────── what the group office can see of its own sessions ───────────────────────── */

exports.mySessions = wrap('mySessions', async (req, res) => {
  const rows = await ActingSession.find({ directorId: oid(req.user.userId) }).sort({ startedAt: -1 }).limit(50);
  const ids = rows.map((r) => r._id);
  const changes = ids.length ? await PendingChange.find({ sessionId: { $in: ids } }).select('sessionId state summary') : [];
  const by = new Map();
  for (const c of changes) {
    const k = String(c.sessionId);
    const n = by.get(k) || { waiting: 0, approved: 0, rejected: 0, failed: 0 };
    n[c.state] = (n[c.state] || 0) + 1; by.set(k, n);
  }
  res.json({
    sessions: rows.map((s) => ({ ...sessionView(s), tally: by.get(String(s._id)) || { waiting: 0, approved: 0, rejected: 0, failed: 0 } })),
    note: 'What you proposed while using each account, and what its owner decided.',
  });
});
