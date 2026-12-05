// Specialist services, communication passports, assistive equipment and the money for access (M05).
//
// It extends the support plans from pass 30 rather than sitting beside them, and keeps the line
// those drew: what to do is not private, why is. A communication passport is the clearest case —
// a teacher is told that a child answers by pointing at a board, and is not told the diagnosis.
//
// Three rules here are refusals rather than features, and each is enforced on the server:
//   · a provider cannot be booked outside their approved scope, or on a lapsed registration;
//   · a device cannot be issued to a child without the guardian's confirmation first;
//   · voice output is never the only way a learner may answer.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const CommPassport = require('../models/CommPassport');
const SpecialistProvider = require('../models/SpecialistProvider');
const ServiceCommitment = require('../models/ServiceCommitment');
const ServiceSession = require('../models/ServiceSession');
const AssistiveDevice = require('../models/AssistiveDevice');
const DeviceLoan = require('../models/DeviceLoan');
const SupportFunding = require('../models/SupportFunding');
const SupportSpend = require('../models/SupportSpend');
const SupportPlan = require('../models/SupportPlan');
const Student = require('../models/Student');
const S = require('../utils/support/services');
const SD = require('../utils/schoolDay');
const N = require('../utils/notify');
const { notify } = N;

const bad = (res, code, message, extra) => res.status(code).json({ message, ...(extra || {}) });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

exports.meta = async (req, res) => {
  try {
    res.json({
      methods: CommPassport.METHODS,
      responses: CommPassport.RESPONSES,
      services: SpecialistProvider.SERVICES,
      sessionStates: ServiceSession.STATES,
      fundingSources: SupportFunding.SOURCES,
      caseAccess: ['adjustments-only', 'plan-goals', 'full-case'],
      notes: {
        responses: 'A learner may answer in any of the accepted ways. Speech is one of them and is never the only one.',
        custody: 'Equipment records who signed for it, not where the person carrying it has been.',
        outcomes: 'Sessions record whether support was delivered. Nothing here measures whether it worked, and nothing here should be used to claim that it did.',
      },
    });
  } catch (e) { sendFailure(res, e); }
};

// ── communication passports ─────────────────────────────────────────────────

// What a member of staff is shown: how to communicate with this child, and nothing about why.
const staffView = (p) => ({
  _id: p._id,
  studentId: p.studentId,
  studentName: p.studentName,
  methods: p.methods || [],
  preferred: p.preferred || '',
  acceptedResponses: p.acceptedResponses || [],
  greeting: p.greeting || '',
  yes: p.yes || '',
  no: p.no || '',
  distress: p.distress || '',
  helps: p.helps || '',
  avoid: p.avoid || '',
  languages: p.languages || [],
  interpreterLanguage: p.interpreterLanguage || '',
  aids: p.aids || [],
  deviceId: p.deviceId || null,
  deviceNotes: p.deviceNotes || '',
  state: p.state,
  reviewOn: p.reviewOn || '',
  // Deliberately absent: `why`, the consent note, and the family's review wording.
});

exports.passports = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const list = await CommPassport.find({ schoolId, state: { $ne: 'Closed' } });
    const full = role === 'admin';
    res.json({
      total: list.length,
      passports: list.map((p) => (full
        ? { ...(p.toObject ? p.toObject() : p) }
        : staffView(p))),
      // The chase list: a passport nobody has read is a document, not a support.
      unread: list
        .filter((p) => !(p.acknowledgements || []).some((a) => sid(a.staffId) === sid(req.user.userId)))
        .map((p) => ({ _id: p._id, studentName: p.studentName })),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.passport = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const p = await CommPassport.findOne({ schoolId, studentId: req.params.studentId });
    if (!p) return bad(res, 404, 'There is no communication passport for that learner.');
    res.json(role === 'admin' ? (p.toObject ? p.toObject() : p) : staffView(p));
  } catch (e) { sendFailure(res, e); }
};

exports.savePassport = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const name = req.actorName || '';
    const b = req.body || {};
    const student = await Student.findById(req.params.studentId);
    if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');

    let p = await CommPassport.findOne({ schoolId, studentId: student._id });
    if (!p) {
      p = new CommPassport({
        schoolId, studentId: student._id,
        studentName: student.fullName || student.name || '',
        createdById: req.user.userId, createdByName: name,
      });
    }

    const methods = Array.isArray(b.methods) ? b.methods.filter((m) => CommPassport.METHODS.includes(m)) : null;
    if (methods) p.methods = methods;
    if (b.preferred !== undefined) {
      if (b.preferred && !CommPassport.METHODS.includes(b.preferred)) return bad(res, 400, 'That is not a way of communicating this knows about.');
      p.preferred = b.preferred || '';
    }
    if (Array.isArray(b.acceptedResponses)) {
      const want = b.acceptedResponses.filter((r) => CommPassport.RESPONSES.includes(r));
      // The rule, not a suggestion: a learner must have more than one way to answer, and a
      // passport that accepts speech alone is refused rather than saved and worked around.
      if (want.length === 1 && want[0] === 'spoken') {
        return bad(res, 400, 'Speech cannot be the only way this learner may answer. Add at least one other accepted response.');
      }
      if (!want.length) return bad(res, 400, 'Say at least one way this learner may answer.');
      p.acceptedResponses = want;
    }
    for (const f of ['greeting', 'yes', 'no', 'distress', 'interpreterLanguage']) {
      if (b[f] !== undefined) p[f] = clean(b[f], 400);
    }
    for (const f of ['helps', 'avoid', 'why', 'deviceNotes', 'consentNote', 'familyReviewNote']) {
      if (b[f] !== undefined) p[f] = clean(b[f], 4000);
    }
    if (Array.isArray(b.languages)) p.languages = b.languages.map((l) => clean(l, 40)).filter(Boolean).slice(0, 8);
    if (Array.isArray(b.aids)) {
      p.aids = b.aids.slice(0, 20).map((a) => ({
        kind: clean(a?.kind, 80), detail: clean(a?.detail, 400), whereKept: clean(a?.whereKept, 120),
      }));
    }
    if (b.deviceId !== undefined) p.deviceId = b.deviceId || null;
    if (b.consentGiven !== undefined) p.consentGiven = !!b.consentGiven;
    if (b.familyReviewedOn !== undefined && (isDay(b.familyReviewedOn) || !b.familyReviewedOn)) p.familyReviewedOn = b.familyReviewedOn || '';
    if (b.reviewOn !== undefined && (isDay(b.reviewOn) || !b.reviewOn)) p.reviewOn = b.reviewOn || '';

    if (b.state !== undefined) {
      if (!['Draft', 'Active', 'Closed'].includes(b.state)) return bad(res, 400, 'That is not a state a passport can be in.');
      // The same rule the support plans use: nothing about a child goes live without the family.
      if (b.state === 'Active' && !p.consentGiven) {
        return bad(res, 422, 'Record the family’s agreement before this passport is used. A document about how a child communicates, written without them, is not a support.', { code: 'NEEDS_CONSENT' });
      }
      p.state = b.state;
    }
    p.updatedByName = name;
    await p.save();
    res.json({ passport: p.toObject ? p.toObject() : p });
  } catch (e) { sendFailure(res, e); }
};

// A member of staff says they have read it, for this term (INC-060, INC-158).
exports.acknowledgePassport = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const p = await CommPassport.findOne({ schoolId, studentId: req.params.studentId });
    if (!p) return bad(res, 404, 'There is no communication passport for that learner.');
    if (p.state !== 'Active') return bad(res, 400, 'This passport is not in use yet.');
    const term = clean(req.body?.term, 40);
    const already = (p.acknowledgements || []).find((a) => sid(a.staffId) === sid(userId) && a.term === term);
    if (already) return res.json({ already: true, at: already.at });
    p.acknowledgements = [...(p.acknowledgements || []), { staffId: userId, staffName: req.actorName || '', at: new Date(), term }];
    await p.save();
    res.json({ recorded: true, readBy: p.acknowledgements.length });
  } catch (e) { sendFailure(res, e); }
};

// ── providers ───────────────────────────────────────────────────────────────

exports.providers = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const list = await SpecialistProvider.find({ schoolId });
    res.json(list.map((p) => ({
      ...(p.toObject ? p.toObject() : p),
      // Said on the row, so a lapsed registration is seen before somebody tries to book.
      registrationLapsed: !!(p.registrationExpires && p.registrationExpires < today),
    })));
  } catch (e) { sendFailure(res, e); }
};

exports.saveProvider = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && !clean(b.name)) return bad(res, 400, 'A provider needs a name.');
    const scope = Array.isArray(b.scope) ? b.scope.filter((s) => SpecialistProvider.SERVICES.includes(s)) : null;
    if (!id && !(scope || []).length) return bad(res, 400, 'Say what this provider is approved to do. A provider with no approved scope cannot be booked for anything.');

    const p = id ? await SpecialistProvider.findById(id) : new SpecialistProvider({ schoolId, addedByName: req.actorName || '' });
    if (id && (!p || sid(p.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such provider.');
    for (const f of ['name', 'organisation', 'phone', 'email', 'qualification', 'registrationBody', 'registrationNo']) {
      if (b[f] !== undefined) p[f] = clean(b[f], 200);
    }
    if (b.note !== undefined) p.note = clean(b.note, 2000);
    if (b.kind !== undefined && ['Staff', 'External'].includes(b.kind)) p.kind = b.kind;
    if (b.staffId !== undefined) p.staffId = b.staffId || null;
    if (b.registrationExpires !== undefined) p.registrationExpires = isDay(b.registrationExpires) ? b.registrationExpires : '';
    if (scope) p.scope = scope;
    if (b.caseAccess !== undefined && ['adjustments-only', 'plan-goals', 'full-case'].includes(b.caseAccess)) p.caseAccess = b.caseAccess;
    if (b.state !== undefined && ['Active', 'Suspended', 'Ended'].includes(b.state)) p.state = b.state;
    await p.save();
    res.status(id ? 200 : 201).json(p);
  } catch (e) { sendFailure(res, e); }
};

// What an outside provider may read of a case. Narrow by default, and never the family's own
// account of their child.
exports.providerCaseView = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const provider = await SpecialistProvider.findById(req.params.id);
    if (!provider || sid(provider.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such provider.');
    const plan = await SupportPlan.findOne({ schoolId, studentId: req.params.studentId });
    if (!plan) return bad(res, 404, 'That learner has no support plan.');
    res.json({
      access: provider.caseAccess,
      view: S.caseViewFor(provider, plan),
      note: 'A provider is shown what they need to deliver the service. The family’s own account of their child is not part of it, whatever access they have been given.',
    });
  } catch (e) { sendFailure(res, e); }
};

// ── what was agreed, and what happened ──────────────────────────────────────

exports.commitments = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.studentId) q.studentId = req.query.studentId;
    if (req.query.state) q.state = clean(req.query.state, 20);
    res.json(await ServiceCommitment.find(q));
  } catch (e) { sendFailure(res, e); }
};

exports.saveCommitment = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id) {
      if (!b.studentId) return bad(res, 400, 'Which learner is this for?');
      if (!SpecialistProvider.SERVICES.includes(clean(b.service, 30))) return bad(res, 400, 'Which service is being agreed?');
      const student = await Student.findById(b.studentId);
      if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
    }
    const c = id ? await ServiceCommitment.findById(id) : new ServiceCommitment({
      schoolId, studentId: b.studentId, service: clean(b.service, 30), agreedByName: req.actorName || '',
    });
    if (id && (!c || sid(c.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such commitment.');

    if (b.providerId !== undefined) {
      if (b.providerId) {
        const prov = await SpecialistProvider.findById(b.providerId);
        const why = S.bookable(prov, c.service, await SD.today(schoolId));
        if (why) return bad(res, 400, why);
        if (sid(prov.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such provider.');
      }
      c.providerId = b.providerId || null;
    }
    if (b.sessionsPer !== undefined && Object.keys(S.PERIOD_DAYS).includes(b.sessionsPer)) c.sessionsPer = b.sessionsPer;
    if (b.sessionsCount !== undefined) c.sessionsCount = Math.max(1, Math.min(20, num(b.sessionsCount)));
    if (b.minutesEach !== undefined) c.minutesEach = Math.max(5, Math.min(480, num(b.minutesEach)));
    if (b.groupSize !== undefined) c.groupSize = Math.max(1, Math.min(30, num(b.groupSize)));
    for (const f of ['startsOn', 'endsOn', 'familyAuthorisedOn']) {
      if (b[f] !== undefined) c[f] = isDay(b[f]) ? b[f] : '';
    }
    if (b.planId !== undefined) c.planId = b.planId || null;
    if (b.fundingId !== undefined) c.fundingId = b.fundingId || null;
    if (b.note !== undefined) c.note = clean(b.note, 2000);
    if (b.familyAuthorisedNote !== undefined) c.familyAuthorisedNote = clean(b.familyAuthorisedNote, 2000);
    if (b.referralOut !== undefined) c.referralOut = !!b.referralOut;
    if (b.state !== undefined && ['Agreed', 'Paused', 'Ended'].includes(b.state)) c.state = b.state;

    // An outside referral needs the family's say-so recorded before it starts (INC-117).
    if (c.referralOut && c.state === 'Agreed' && !c.familyAuthorisedOn) {
      return bad(res, 422, 'A referral outside the school needs the family’s authorisation recorded before it starts.', { code: 'NEEDS_AUTHORISATION' });
    }
    await c.save();
    res.status(id ? 200 : 201).json(c);
  } catch (e) { sendFailure(res, e); }
};

exports.sessions = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.studentId) q.studentId = req.query.studentId;
    if (req.query.providerId) q.providerId = req.query.providerId;
    let list = await ServiceSession.find(q);
    if (req.query.from) list = list.filter((s) => s.onDate >= req.query.from);
    if (req.query.to) list = list.filter((s) => s.onDate <= req.query.to);
    res.json(list.sort((a, b) => String(b.onDate).localeCompare(String(a.onDate))).slice(0, 400));
  } catch (e) { sendFailure(res, e); }
};

exports.book = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    if (!b.providerId) return bad(res, 400, 'Who is delivering it?');
    if (!isDay(b.onDate)) return bad(res, 400, 'The date should look like 2026-03-14.');

    let commitment = null;
    let service = clean(b.service, 30);
    let studentId = b.studentId;
    if (b.commitmentId) {
      commitment = await ServiceCommitment.findById(b.commitmentId);
      if (!commitment || sid(commitment.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such commitment.');
      service = commitment.service;
      studentId = commitment.studentId;
    }
    if (!studentId) return bad(res, 400, 'Which learner is this for?');
    if (!SpecialistProvider.SERVICES.includes(service)) return bad(res, 400, 'Which service is this?');

    const provider = await SpecialistProvider.findById(b.providerId);
    if (!provider || sid(provider.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such provider.');
    // The refusal that matters: scope and a current registration, checked at booking.
    const why = S.bookable(provider, service, today);
    if (why) return bad(res, 400, why);

    // A room cannot hold two sessions at once.
    const room = clean(b.room, 80);
    if (room && b.startsAt) {
      const clash = (await ServiceSession.find({ schoolId, onDate: b.onDate, room }))
        .find((s) => s.state === 'Booked' && s.startsAt === clean(b.startsAt, 5));
      if (clash) return bad(res, 409, `${room} is already booked at that time.`);
    }

    const session = await ServiceSession.create({
      schoolId,
      studentId,
      commitmentId: commitment ? commitment._id : null,
      providerId: provider._id,
      service,
      onDate: b.onDate,
      startsAt: clean(b.startsAt, 5),
      minutes: num(b.minutes) || (commitment ? commitment.minutesEach : 30),
      modality: ['in-person', 'video', 'phone', 'home-visit'].includes(b.modality) ? b.modality : 'in-person',
      room,
      equipment: Array.isArray(b.equipment) ? b.equipment.map((x) => clean(x, 80)).filter(Boolean).slice(0, 10) : [],
      recordedById: req.user.userId,
      recordedByName: req.actorName || '',
    });
    res.status(201).json(session);
  } catch (e) { sendFailure(res, e); }
};

// What happened. The only states are about delivery; there is nowhere to record whether it helped.
exports.recordSession = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const s = await ServiceSession.findById(req.params.id);
    if (!s || sid(s.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such session.');
    const b = req.body || {};
    const state = clean(b.state, 20);
    if (!ServiceSession.STATES.includes(state)) return bad(res, 400, 'That is not a state a session can be in.');
    if (['Cancelled', 'Missed'].includes(state)) {
      if (!clean(b.reason)) return bad(res, 400, 'Say why it did not happen. A pattern of missed sessions is what a review needs to see.');
      if (!['school', 'provider', 'family', 'learner'].includes(b.reasonSide)) {
        return bad(res, 400, 'Say whose side it was on: the school, the provider, the family or the learner. They are different problems.');
      }
      s.reason = clean(b.reason, 500);
      s.reasonSide = b.reasonSide;
    }
    if (state === 'Delivered') {
      s.minutes = num(b.minutes) || s.minutes;
      if (!s.minutes) return bad(res, 400, 'How long did it take?');
    }
    if (state === 'Rescheduled') {
      if (!isDay(b.toDate)) return bad(res, 400, 'What date was it moved to?');
      const next = await ServiceSession.create({
        schoolId, studentId: s.studentId, commitmentId: s.commitmentId, providerId: s.providerId,
        service: s.service, onDate: b.toDate, startsAt: clean(b.startsAt, 5) || s.startsAt,
        minutes: s.minutes, modality: s.modality, room: clean(b.room, 80) || s.room,
        recordedById: req.user.userId, recordedByName: req.actorName || '',
      });
      s.rescheduledToId = next._id;
    }
    if (b.note !== undefined) s.note = clean(b.note, 4000);
    s.state = state;
    s.recordedByName = req.actorName || s.recordedByName;
    await s.save();
    res.json(s);
  } catch (e) { sendFailure(res, e); }
};

exports.fidelity = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const from = isDay(req.query.from) ? req.query.from
      : new Date(new Date(`${today}T00:00:00Z`).getTime() - 90 * 86400000).toISOString().slice(0, 10);
    const to = isDay(req.query.to) ? req.query.to : today;
    res.json(await S.fidelity(schoolId, { studentId: req.query.studentId || null, from, to }));
  } catch (e) { sendFailure(res, e); }
};

// ── equipment ───────────────────────────────────────────────────────────────

exports.devices = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.state) q.state = clean(req.query.state, 20);
    if (req.query.spares === '1') q.isSpare = true;
    const list = await AssistiveDevice.find(q);
    const today = await SD.today(schoolId);
    res.json({
      devices: list,
      // What to do before something fails, rather than after.
      serviceDue: list.filter((d) => d.serviceDueOn && d.serviceDueOn <= today).map((d) => ({ _id: d._id, assetTag: d.assetTag, name: d.name, serviceDueOn: d.serviceDueOn })),
      spares: list.filter((d) => d.isSpare && d.state === 'Available').length,
      note: 'This records who signed for a device, not where it is. A device issued to a child stands in for the child, and tracking one would track the other.',
    });
  } catch (e) { sendFailure(res, e); }
};

exports.saveDevice = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && (!clean(b.assetTag) || !clean(b.name))) return bad(res, 400, 'A device needs an asset tag and a name.');

    // Said once, plainly: there is no field for this, and asking for one is refused.
    if (b.location !== undefined || b.lastSeenAt !== undefined || b.gps !== undefined || b.tracker !== undefined) {
      return bad(res, 400, 'This records who holds a device, not where it is. A device issued to a child stands in for the child, so its whereabouts are not kept.');
    }

    const d = id ? await AssistiveDevice.findById(id) : new AssistiveDevice({ schoolId, addedByName: req.actorName || '' });
    if (id && (!d || sid(d.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such device.');
    for (const f of ['assetTag', 'name', 'category', 'make', 'model', 'serial', 'baseLocation', 'purchaseOrderRef']) {
      if (b[f] !== undefined) d[f] = clean(b[f], 120);
    }
    for (const f of ['compatibility', 'personalisation', 'note']) if (b[f] !== undefined) d[f] = clean(b[f], 4000);
    for (const f of ['servicedOn', 'serviceDueOn', 'replaceOn']) if (b[f] !== undefined) d[f] = isDay(b[f]) ? b[f] : '';
    if (b.serviceEveryMonths !== undefined) d.serviceEveryMonths = Math.max(0, Math.min(120, num(b.serviceEveryMonths)));
    if (b.isSpare !== undefined) d.isSpare = !!b.isSpare;
    if (b.cost !== undefined) d.cost = num(b.cost);
    if (b.fundingId !== undefined) d.fundingId = b.fundingId || null;
    if (b.state !== undefined && ['Available', 'OnLoan', 'InRepair', 'Retired', 'Lost'].includes(b.state)) {
      if (b.state === 'Available' && d.currentLoanId) return bad(res, 400, 'This is out on loan. Take it back first.');
      d.state = b.state;
    }
    // Serviced today means the next one is due in however many months the school set.
    if (b.servicedOn && d.serviceEveryMonths) {
      const dt = new Date(`${d.servicedOn}T00:00:00Z`);
      dt.setUTCMonth(dt.getUTCMonth() + d.serviceEveryMonths);
      d.serviceDueOn = dt.toISOString().slice(0, 10);
    }
    await d.save();
    res.status(id ? 200 : 201).json(d);
  } catch (e) { sendFailure(res, e); }
};

exports.issue = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    const d = await AssistiveDevice.findById(req.params.id);
    if (!d || sid(d.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such device.');
    if (d.state === 'OnLoan' || d.currentLoanId) return bad(res, 409, 'This device is already out.');
    if (['Retired', 'Lost'].includes(d.state)) return bad(res, 400, `This device is ${d.state.toLowerCase()}.`);

    const toKind = clean(b.toKind, 10);
    if (!['student', 'staff', 'repair'].includes(toKind)) return bad(res, 400, 'Who is it going to — a learner, a member of staff, or for repair?');

    let toName = clean(b.toName, 120);
    let studentId = null;
    if (toKind === 'student') {
      if (!b.studentId) return bad(res, 400, 'Which learner?');
      const student = await Student.findById(b.studentId);
      if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
      studentId = student._id;
      toName = student.fullName || student.name || toName;
      // The refusal that matters. A family that has not agreed to be responsible for a device
      // has not agreed, and recording the loan anyway is a bill waiting to land on them.
      if (!b.guardianConfirmed) {
        return bad(res, 422, 'A device goes to a learner only once a guardian has confirmed they know and agree. Record that first.', { code: 'NEEDS_GUARDIAN' });
      }
      if (!clean(b.guardianName)) return bad(res, 400, 'Which guardian confirmed it?');
    }

    let loan;
    await mongoose.withTransaction(async () => {
      loan = await DeviceLoan.create({
        schoolId, deviceId: d._id, toKind, studentId,
        staffId: toKind === 'staff' ? (b.staffId || null) : null,
        toName,
        outOn: isDay(b.outOn) ? b.outOn : today,
        dueOn: isDay(b.dueOn) ? b.dueOn : '',
        conditionOut: clean(b.conditionOut, 400),
        accessoriesOut: Array.isArray(b.accessoriesOut) ? b.accessoriesOut.map((x) => clean(x, 80)).filter(Boolean).slice(0, 12) : [],
        guardianConfirmed: toKind === 'student' ? true : !!b.guardianConfirmed,
        guardianName: clean(b.guardianName, 120),
        guardianNote: clean(b.guardianNote, 1000),
        guardianConfirmedOn: toKind === 'student' ? today : '',
        issuedByName: req.actorName || '',
      });
      d.state = toKind === 'repair' ? 'InRepair' : 'OnLoan';
      d.heldByKind = toKind;
      d.heldByName = toName;
      d.currentLoanId = loan._id;
      await d.save();
    });

    if (studentId) {
      // Told through guardian rights rather than to every parent on the record: who may be
      // contacted about a child is already decided elsewhere, and this is not the place to differ.
      try {
        await notify({
          schoolId,
          recipients: await N.parentsOf(schoolId, [studentId]),
          title: 'Equipment signed out',
          body: `${d.name} has been signed out for ${toName}${loan.dueOn ? `, due back ${loan.dueOn}` : ''}.`,
          link: '/parent/dashboard#/home',
        });
      } catch (e) { /* the loan stands whether or not the notice went */ }
    }
    res.status(201).json({ loan, device: d });
  } catch (e) { sendFailure(res, e); }
};

exports.takeBack = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    const d = await AssistiveDevice.findById(req.params.id);
    if (!d || sid(d.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such device.');
    if (!d.currentLoanId) return bad(res, 400, 'This device is not out on loan.');
    const loan = await DeviceLoan.findById(d.currentLoanId);
    if (!loan) return bad(res, 404, 'The loan record is missing.');

    const lost = !!b.lost;
    await mongoose.withTransaction(async () => {
      loan.backOn = isDay(b.backOn) ? b.backOn : today;
      loan.conditionBack = clean(b.conditionBack, 400);
      loan.faultReported = clean(b.faultReported, 2000);
      loan.state = lost ? 'Lost' : 'Returned';
      loan.takenBackByName = req.actorName || '';
      await loan.save();
      d.currentLoanId = null;
      d.heldByKind = 'store';
      d.heldByName = '';
      d.state = lost ? 'Lost' : (loan.faultReported ? 'InRepair' : 'Available');
      await d.save();
    });

    // A fault with no spare is the thing a school needs to be told, not to discover.
    const spares = await AssistiveDevice.find({ schoolId, isSpare: true, state: 'Available', category: d.category });
    res.json({
      loan,
      device: d,
      cover: loan.faultReported
        ? (spares.length
          ? { spare: { _id: spares[0]._id, assetTag: spares[0].assetTag, name: spares[0].name }, note: 'A spare of the same kind is available.' }
          : { spare: null, note: `Nothing of the same kind is spare, so whoever was using ${d.name} is without it.` })
        : null,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.loans = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const q = { schoolId };
    if (req.query.studentId) q.studentId = req.query.studentId;
    if (req.query.open === '1') q.state = 'Open';
    const list = await DeviceLoan.find(q);
    res.json({
      loans: list.sort((a, b2) => String(b2.outOn).localeCompare(String(a.outOn))).slice(0, 300),
      overdue: list.filter((l) => l.state === 'Open' && l.dueOn && l.dueOn < today)
        .map((l) => ({ _id: l._id, toName: l.toName, dueOn: l.dueOn })),
    });
  } catch (e) { sendFailure(res, e); }
};

// ── money for access ────────────────────────────────────────────────────────

exports.funds = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await SupportFunding.find({ schoolId }));
  } catch (e) { sendFailure(res, e); }
};

exports.saveFund = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && (!clean(b.code) || !clean(b.title))) return bad(res, 400, 'A fund needs a code and a title.');
    const f = id ? await SupportFunding.findById(id) : new SupportFunding({ schoolId, openedByName: req.actorName || '' });
    if (id && (!f || sid(f.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such fund.');
    for (const x of ['code', 'title', 'funder', 'currency']) if (b[x] !== undefined) f[x] = clean(b[x], 120);
    for (const x of ['restrictionNote', 'eligibilityNote', 'note']) if (b[x] !== undefined) f[x] = clean(b[x], 4000);
    if (b.source !== undefined && SupportFunding.SOURCES.includes(b.source)) f.source = b.source;
    if (b.restricted !== undefined) f.restricted = !!b.restricted;
    if (b.amount !== undefined) f.amount = num(b.amount);
    for (const x of ['startsOn', 'endsOn']) if (b[x] !== undefined) f[x] = isDay(b[x]) ? b[x] : '';
    if (b.state !== undefined && ['Open', 'Closed'].includes(b.state)) f.state = b.state;
    // A restricted fund that does not say what it is restricted to is not restricted, it is just
    // confusing — and the confusion lands on whoever has to answer the funder.
    if (f.restricted && !clean(f.restrictionNote)) return bad(res, 400, 'Say what this fund may be spent on. A restriction nobody wrote down cannot be honoured.');
    await f.save();
    res.status(id ? 200 : 201).json(f);
  } catch (e) { sendFailure(res, e); }
};

exports.requests = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.state) q.state = clean(req.query.state, 20);
    if (req.query.studentId) q.studentId = req.query.studentId;
    res.json(await SupportSpend.find(q));
  } catch (e) { sendFailure(res, e); }
};

exports.request = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const today = await SD.today(schoolId);
    const b = req.body || {};
    if (!clean(b.what)) return bad(res, 400, 'What is being asked for?');
    if (!b.studentId && !b.forSchool) return bad(res, 400, 'Is this for a learner, or for the school?');
    if (b.studentId) {
      const student = await Student.findById(b.studentId);
      if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
    }
    const row = await SupportSpend.create({
      schoolId,
      fundingId: b.fundingId || null,
      studentId: b.studentId || null,
      forSchool: !!b.forSchool,
      what: clean(b.what, 300),
      kind: ['device', 'service', 'adaptation', 'transport', 'material', 'training', 'other'].includes(b.kind) ? b.kind : 'other',
      amount: num(b.amount),
      familyPays: num(b.familyPays),
      note: clean(b.note, 2000),
      requestedById: userId,
      requestedByName: req.actorName || '',
      requestedOn: today,
    });
    res.status(201).json({
      request: row,
      // Said at the moment of asking, while there is still time to tell the family something else.
      note: row.familyPays > 0
        ? `The family is being asked to cover ${row.familyPays}. Tell them before it is agreed, not on a bill.`
        : '',
    });
  } catch (e) { sendFailure(res, e); }
};

// Decided by somebody other than whoever asked. A refusal needs its reason, because the
// unmet-need report is built out of refusals and one with no reason cannot be reported on.
exports.decide = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const today = await SD.today(schoolId);
    const row = await SupportSpend.findById(req.params.id);
    if (!row || sid(row.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such request.');
    if (row.state !== 'Requested') return bad(res, 400, `This request is already ${row.state.toLowerCase()}.`);
    if (sid(row.requestedById) === sid(userId)) {
      return bad(res, 403, 'Whoever asked for money cannot be the one who approves it. Ask another administrator.');
    }
    const authorise = req.body?.authorise !== false;
    const reason = clean(req.body?.reason, 2000);
    if (!authorise && !reason) return bad(res, 400, 'Say why it is refused. The report of what the school could not provide is built from these reasons.');

    if (authorise && row.fundingId) {
      const fund = await SupportFunding.findById(row.fundingId);
      if (fund && fund.state === 'Closed') return bad(res, 400, `${fund.code} is closed.`);
      if (fund && fund.amount) {
        const spent = (await SupportSpend.find({ schoolId, fundingId: fund._id }))
          .filter((s) => ['Authorised', 'Delivered'].includes(s.state))
          .reduce((n, s) => n + (s.amount || 0), 0);
        if (spent + (row.amount || 0) > fund.amount) {
          return bad(res, 400, `${fund.code} has ${fund.amount - spent} left, and this is ${row.amount}.`);
        }
      }
    }
    row.state = authorise ? 'Authorised' : 'Refused';
    row.decidedById = userId;
    row.decidedByName = req.actorName || '';
    row.decidedOn = today;
    row.reason = reason;
    await row.save();
    res.json(row);
  } catch (e) { sendFailure(res, e); }
};

// An invoice is matched against sessions that actually happened, not against the agreement.
exports.matchInvoice = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const row = await SupportSpend.findById(req.params.id);
    if (!row || sid(row.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such request.');
    if (!['Authorised', 'Delivered'].includes(row.state)) return bad(res, 400, 'Authorise the request before matching an invoice to it.');
    const b = req.body || {};
    if (!clean(b.ref)) return bad(res, 400, 'What is the invoice reference?');
    const result = await S.matchInvoice(schoolId, row, {
      ref: clean(b.ref, 80), amount: num(b.amount), from: isDay(b.from) ? b.from : '', to: isDay(b.to) ? b.to : '',
    });
    row.invoiceRef = clean(b.ref, 80);
    row.invoiceAmount = num(b.amount);
    row.invoiceMatchedOn = today;
    row.invoiceMatchNote = result.why;
    if (result.matched) row.state = 'Delivered';
    await row.save();
    res.json({ request: row, match: result });
  } catch (e) { sendFailure(res, e); }
};

exports.utilisation = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await S.utilisation(schoolId, { from: isDay(req.query.from) ? req.query.from : '', to: isDay(req.query.to) ? req.query.to : '' }));
  } catch (e) { sendFailure(res, e); }
};

// ── age of majority ─────────────────────────────────────────────────────────

exports.majority = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    if (req.params.studentId) {
      const m = await S.majority(schoolId, req.params.studentId, today);
      if (!m) return bad(res, 404, 'No such learner.');
      return res.json(m);
    }
    res.json(await S.reachingMajority(schoolId, today));
  } catch (e) { sendFailure(res, e); }
};
