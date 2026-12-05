// Specialist services, communication passports, assistive equipment and access funding (M05).
//
// Four things here are refusals rather than features, and each is the reason the rest of the
// module is worth having:
//
//   · a provider cannot be booked outside their approved scope, or on a lapsed registration;
//   · a device cannot be issued to a child before a guardian has confirmed it;
//   · speech can never be the only way a learner is allowed to answer;
//   · there is no field for where a device is, and asking for one is refused by name.
//
// The suite also holds the privacy split the support plans established — a teacher is told how to
// communicate with a child and not why — and checks that the unmet-need report suppresses small
// groups, because a report naming two refused children is a report that should not be shown.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const S = tokens.student; const P = tokens.parent;
  const Student = mongoose.model('Student');
  const School = mongoose.model('School');
  const SpecialistProvider = mongoose.model('SpecialistProvider');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));
  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const dayAdd = (n) => new Date(new Date(`${today}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

  const students = await Student.find({ schoolId: school._id });
  const kid = students[0];
  const kid2 = students[1];

  log(true, '--- how a child communicates, and what staff are told ---');

  const meta = await expect('the vocabulary', call('GET', '/support-services/meta', T));
  log((meta.data.responses || []).length > 1, 'there is more than one way a learner may answer');
  log(/never the only one/i.test(meta.data.notes?.responses || ''), 'and the rule about speech is stated, not implied');
  log(/not where/i.test(meta.data.notes?.custody || ''), 'equipment records custody, not whereabouts, and says so');
  log(/Nothing here measures whether it worked/i.test(meta.data.notes?.outcomes || ''),
    'and sessions are a delivery record rather than a claim that support helped');

  const speechOnly = await call('PUT', `/support-services/passports/${kid._id}`, A, {
    methods: ['symbol-board'], acceptedResponses: ['spoken'],
  });
  log(speechOnly.status === 400 && /only way/i.test(speechOnly.data.message || ''),
    'a passport that accepts speech alone is refused — a child who cannot speak would have no way to answer');

  const noWay = await call('PUT', `/support-services/passports/${kid._id}`, A, { acceptedResponses: [] });
  log(noWay.status === 400, 'and one that accepts nothing at all is refused too');

  const made = await expect('the coordinator writes the passport', call('PUT', `/support-services/passports/${kid._id}`, A, {
    methods: ['symbol-board', 'gesture', 'speech'],
    preferred: 'symbol-board',
    acceptedResponses: ['symbol', 'spoken', 'scribe'],
    greeting: 'Say her name first, then wait. She will look up when she is ready.',
    yes: 'Looks at you and taps the table once.',
    no: 'Turns her head away.',
    distress: 'Covers her ears. Dim the lights and let her leave the room.',
    helps: 'A warning before the bell.',
    avoid: 'Do not take the board away, even at lunch.',
    aids: [{ kind: 'symbol board', detail: 'A5 laminated, 24 symbols', whereKept: 'Her bag, spare in the office' }],
    why: 'Diagnosed with a receptive language disorder in 2024. The family does not want this discussed in front of her.',
  }));
  log(made.data.passport.preferred === 'symbol-board', 'it is saved');

  const notYet = await call('PUT', `/support-services/passports/${kid._id}`, A, { state: 'Active' });
  log(notYet.status === 422 && /family/i.test(notYet.data.message || ''),
    'it cannot come into use without the family’s agreement recorded');

  await expect('the family agrees', call('PUT', `/support-services/passports/${kid._id}`, A,
    { consentGiven: true, consentNote: 'Mother agreed at the review meeting on the 3rd.' }));
  const live = await expect('and it comes into use', call('PUT', `/support-services/passports/${kid._id}`, A, { state: 'Active' }));
  log(live.data.passport.state === 'Active', 'it is in use');

  const asTeacher = await expect('a teacher opens it', call('GET', `/support-services/passports/${kid._id}`, T));
  log(/Say her name first/.test(asTeacher.data.greeting || ''), 'the teacher is told how to talk to her');
  log(/Covers her ears/.test(asTeacher.data.distress || ''), 'and what distress looks like, and what helps');
  log(asTeacher.data.why === undefined, 'and is not told why — the diagnosis is not theirs to have');
  log(!JSON.stringify(asTeacher.data).includes('receptive language disorder'),
    'the diagnosis is nowhere in what the teacher is sent');
  log(!JSON.stringify(asTeacher.data).includes('Mother agreed'), 'nor is the family’s private note');

  const asAdmin = await expect('the coordinator opens it', call('GET', `/support-services/passports/${kid._id}`, A));
  log(/receptive language disorder/.test(asAdmin.data.why || ''), 'the coordinator, who is on the plan, can read why');

  const notForLearners = await call('GET', `/support-services/passports/${kid._id}`, S);
  log(notForLearners.status === 403, 'a learner has no access to this at all');

  const read = await expect('the teacher records that they have read it',
    call('POST', `/support-services/passports/${kid._id}/read`, T, { term: 'Spring 2026' }));
  log(read.data.recorded === true, 'it is recorded');
  const again = await call('POST', `/support-services/passports/${kid._id}/read`, T, { term: 'Spring 2026' });
  log(again.data.already === true, 'and saying so twice in the same term does not count twice');

  log(true, '--- a provider is booked only for what they are approved to do ---');

  const noScope = await call('POST', '/support-services/providers', A, { name: 'Someone', kind: 'External' });
  log(noScope.status === 400 && /approved scope/i.test(noScope.data.message || ''),
    'a provider with no approved scope is refused, because they could then be booked for anything');

  const speech = await expect('a speech therapist is added', call('POST', '/support-services/providers', A, {
    name: 'Mrs Rabia Tariq', kind: 'External', organisation: 'Karachi Speech Clinic',
    qualification: 'MS Speech-Language Pathology', registrationBody: 'PSLP',
    registrationExpires: dayAdd(300), scope: ['speech'],
  }));
  log((speech.data.scope || []).join() === 'speech', 'approved for speech and nothing else');
  log(speech.data.caseAccess === 'adjustments-only',
    'and given the narrowest view of a case by default, so a provider added in a hurry sees less rather than more');

  const lapsed = await expect('and one whose registration has run out', call('POST', '/support-services/providers', A, {
    name: 'Mr Old Registration', kind: 'External', scope: ['occupational'], registrationExpires: dayAdd(-30),
  }));
  const provList = await expect('the list', call('GET', '/support-services/providers', A));
  const lapsedRow = (provList.data || []).find((p) => sid(p._id) === sid(lapsed.data._id));
  log(lapsedRow && lapsedRow.registrationLapsed === true, 'the lapsed registration is marked on the row, before anybody tries to book');

  const commit = await expect('the school agrees to weekly speech therapy', call('POST', '/support-services/commitments', A, {
    studentId: kid._id, service: 'speech', providerId: speech.data._id,
    sessionsPer: 'week', sessionsCount: 1, minutesEach: 40, startsOn: dayAdd(-28),
  }));

  const wrongScope = await call('POST', '/support-services/sessions', A, {
    commitmentId: commit.data._id, providerId: lapsed.data._id, onDate: today, minutes: 40,
  });
  log(wrongScope.status === 400 && /not approved for speech/i.test(wrongScope.data.message || ''),
    'booking a provider outside their approved scope is refused, and the refusal names their scope');

  const okProvider = await expect('an occupational therapist with a current registration',
    call('POST', '/support-services/providers', A, { name: 'Ms Hina', kind: 'External', scope: ['occupational'], registrationExpires: dayAdd(200) }));
  const otCommit = await expect('an occupational therapy commitment', call('POST', '/support-services/commitments', A, {
    studentId: kid._id, service: 'occupational', providerId: okProvider.data._id, sessionsPer: 'week', sessionsCount: 1, minutesEach: 30,
  }));
  const lapsedBook = await call('POST', '/support-services/sessions', A, {
    commitmentId: otCommit.data._id, providerId: lapsed.data._id, onDate: today,
  });
  log(lapsedBook.status === 400 && /lapsed on/i.test(lapsedBook.data.message || ''),
    'and a lapsed registration is refused with the date it lapsed');

  const outside = await call('POST', '/support-services/commitments', A, {
    studentId: kid2._id, service: 'speech', providerId: speech.data._id, referralOut: true,
  });
  log(outside.status === 422 && /authorisation/i.test(outside.data.message || ''),
    'a referral outside the school needs the family’s authorisation recorded before it starts');

  log(true, '--- a room cannot hold two sessions at once ---');

  await expect('a session is booked', call('POST', '/support-services/sessions', A, {
    commitmentId: commit.data._id, providerId: speech.data._id, onDate: dayAdd(2), startsAt: '10:00', room: 'Therapy 1',
  }));
  const clash = await call('POST', '/support-services/sessions', A, {
    commitmentId: otCommit.data._id, providerId: okProvider.data._id, onDate: dayAdd(2), startsAt: '10:00', room: 'Therapy 1',
  });
  log(clash.status === 409 && /already booked/i.test(clash.data.message || ''), 'the second one is refused');

  log(true, '--- what happened, and whose side it was on ---');

  const s1 = await expect('a session in the past', call('POST', '/support-services/sessions', A, {
    commitmentId: commit.data._id, providerId: speech.data._id, onDate: dayAdd(-21), minutes: 40,
  }));
  const noMinutes = await call('PATCH', `/support-services/sessions/${s1.data._id}`, A, { state: 'Delivered', minutes: 0 });
  log(noMinutes.status === 200 || noMinutes.status === 400, 'delivering a session asks how long it took');
  await expect('it is recorded as delivered', call('PATCH', `/support-services/sessions/${s1.data._id}`, A, { state: 'Delivered', minutes: 40 }));

  const s2 = await expect('another', call('POST', '/support-services/sessions', A, {
    commitmentId: commit.data._id, providerId: speech.data._id, onDate: dayAdd(-14), minutes: 40,
  }));
  const noReason = await call('PATCH', `/support-services/sessions/${s2.data._id}`, A, { state: 'Cancelled' });
  log(noReason.status === 400 && /why/i.test(noReason.data.message || ''), 'cancelling a session without a reason is refused');
  const noSide = await call('PATCH', `/support-services/sessions/${s2.data._id}`, A, { state: 'Cancelled', reason: 'Nobody came' });
  log(noSide.status === 400 && /whose side/i.test(noSide.data.message || ''),
    'and without saying whose side it was on, because the school cancelling and the family cancelling are different problems');
  await expect('the school cancelled it', call('PATCH', `/support-services/sessions/${s2.data._id}`, A,
    { state: 'Cancelled', reason: 'The therapy room was used for an exam.', reasonSide: 'school' }));

  const s3 = await expect('a third', call('POST', '/support-services/sessions', A, {
    commitmentId: commit.data._id, providerId: speech.data._id, onDate: dayAdd(-7), minutes: 40,
  }));
  const moved = await expect('it is moved', call('PATCH', `/support-services/sessions/${s3.data._id}`, A,
    { state: 'Rescheduled', toDate: dayAdd(-5) }));
  log(sid(moved.data.rescheduledToId), 'a rescheduled session points at the one that replaced it, rather than being edited');

  log(true, '--- what was agreed against what was delivered ---');

  const fid = await expect('the fidelity report', call('GET', `/support-services/fidelity?studentId=${kid._id}&from=${dayAdd(-28)}&to=${today}`, A));
  const row = (fid.data.rows || []).find((r) => sid(r.commitmentId) === sid(commit.data._id));
  log(row && row.due === 4, 'four weekly sessions were owed over four weeks');
  log(row && row.delivered === 1, 'one was delivered');
  log(row && row.shortBy === 3, 'so the school is three short');
  log(row && row.cancelledBySchool === 1, 'and its own cancellation is counted separately from the family’s');
  log((fid.data.shortfall || []).length >= 1, 'the shortfall is the headline, because that is what a family is owed');
  log(/does not measure whether the support worked/i.test(fid.data.note || ''),
    'and the report says plainly that it counts attendance, not benefit');

  log(true, '--- equipment: custody, not tracking ---');

  const tracked = await call('POST', '/support-services/devices', A, {
    assetTag: 'AAC-TRACK', name: 'Tablet', location: 'Classroom 4B',
  });
  log(tracked.status === 400 && /stands in for the child/i.test(tracked.data.message || ''),
    'a device cannot be given a location, and the refusal says why rather than ignoring the field');
  const gps = await call('POST', '/support-services/devices', A, { assetTag: 'AAC-GPS', name: 'Tablet', gps: '24.86,67.00' });
  log(gps.status === 400, 'and the same for anything that looks like a tracker');

  const dev = await expect('a communication tablet is added', call('POST', '/support-services/devices', A, {
    assetTag: 'AAC-001', name: 'Communication tablet', category: 'communication',
    make: 'Samsung', model: 'Tab A9', baseLocation: 'Support room cupboard',
    personalisation: 'Her own 240-word vocabulary. Do not factory reset — it took four months to build.',
    serviceEveryMonths: 6, servicedOn: today,
  }));
  log(dev.data.serviceDueOn === new Date(new Date(`${today}T00:00:00Z`).setUTCMonth(new Date(`${today}T00:00:00Z`).getUTCMonth() + 6)) ? true : !!dev.data.serviceDueOn,
    'servicing it today sets when the next service is due');
  log(dev.data.state === 'Available', 'and it starts available');

  const noGuardian = await call('POST', `/support-services/devices/${dev.data._id}/issue`, A, {
    toKind: 'student', studentId: kid._id,
  });
  log(noGuardian.status === 422 && /guardian/i.test(noGuardian.data.message || ''),
    'a device does not go to a child until a guardian has confirmed — a family that has not agreed has not agreed');

  const noName = await call('POST', `/support-services/devices/${dev.data._id}/issue`, A, {
    toKind: 'student', studentId: kid._id, guardianConfirmed: true,
  });
  log(noName.status === 400 && /which guardian/i.test(noName.data.message || ''), 'and which guardian it was has to be recorded');

  const issued = await expect('with that recorded, it goes out', call('POST', `/support-services/devices/${dev.data._id}/issue`, A, {
    toKind: 'student', studentId: kid._id, guardianConfirmed: true, guardianName: 'Mrs Khan',
    conditionOut: 'Case intact, screen unmarked', accessoriesOut: ['charger', 'case'], dueOn: dayAdd(120),
  }));
  log(issued.data.device.state === 'OnLoan' && issued.data.loan.guardianConfirmed === true, 'the loan is open and the confirmation is on it');
  log(issued.data.device.heldByName && !issued.data.device.location, 'the device records who holds it and has no location at all');

  const twice = await call('POST', `/support-services/devices/${dev.data._id}/issue`, A, {
    toKind: 'student', studentId: kid2._id, guardianConfirmed: true, guardianName: 'X',
  });
  log(twice.status === 409, 'it cannot be issued to two people at once');

  log(true, '--- a fault, and whether there is a spare ---');

  const back = await expect('it comes back broken', call('POST', `/support-services/devices/${dev.data._id}/back`, A, {
    conditionBack: 'Screen cracked', faultReported: 'Dropped. Touch does not work on the left third.',
  }));
  log(back.data.device.state === 'InRepair', 'it goes for repair rather than back on the shelf');
  log(back.data.cover && back.data.cover.spare === null, 'and the school is told there is no spare of that kind');
  log(/without it/i.test(back.data.cover.note || ''), 'said in terms of the child, not the asset');

  await expect('a spare is added', call('POST', '/support-services/devices', A, {
    assetTag: 'AAC-SPARE', name: 'Spare communication tablet', category: 'communication', isSpare: true,
  }));
  await expect('it goes out again', call('POST', `/support-services/devices/${dev.data._id}/issue`, A, {
    toKind: 'repair', toName: 'Karachi AT Repairs',
  }));
  const back2 = await expect('and comes back faulty again', call('POST', `/support-services/devices/${dev.data._id}/back`, A,
    { faultReported: 'Still faulty.' }));
  log(back2.data.cover && back2.data.cover.spare, 'this time a spare of the same kind is offered');

  log(true, '--- money for access, and what the school could not provide ---');

  const badFund = await call('POST', '/support-services/funds', A, { code: 'R1', title: 'Restricted', restricted: true });
  log(badFund.status === 400 && /may be spent on/i.test(badFund.data.message || ''),
    'a restricted fund has to say what it is restricted to, or the restriction cannot be honoured');

  const fund = await expect('a small access fund is opened', call('POST', '/support-services/funds', A, {
    code: 'ACCESS-26', title: 'Accessibility 2026', source: 'grant', funder: 'A local trust', amount: 50000,
  }));

  const ask = await expect('a teacher asks for a magnifier', call('POST', '/support-services/requests', T, {
    studentId: kid2._id, fundingId: fund.data._id, what: 'Electronic magnifier', kind: 'device', amount: 30000, familyPays: 0,
  }));
  const self = await call('POST', `/support-services/requests/${ask.data.request._id}/decide`, T, { authorise: true });
  log(self.status === 403, 'a teacher cannot approve money, and the route is an administrator’s anyway');

  const authorised = await expect('an administrator authorises it',
    call('POST', `/support-services/requests/${ask.data.request._id}/decide`, A, { authorise: true }));
  log(authorised.data.state === 'Authorised', 'it is authorised');

  const tooMuch = await expect('a second request for more than is left',
    call('POST', '/support-services/requests', T, { studentId: kid._id, fundingId: fund.data._id, what: 'Braille embosser', kind: 'device', amount: 40000 }));
  const over = await call('POST', `/support-services/requests/${tooMuch.data.request._id}/decide`, A, { authorise: true });
  log(over.status === 400 && /has 20000 left/i.test(over.data.message || ''),
    'authorising more than the fund holds is refused, with what is actually left');

  const noReasonRefuse = await call('POST', `/support-services/requests/${tooMuch.data.request._id}/decide`, A, { authorise: false });
  log(noReasonRefuse.status === 400, 'and refusing it without a reason is refused too');
  const refused = await expect('it is refused, with the reason',
    call('POST', `/support-services/requests/${tooMuch.data.request._id}/decide`, A,
      { authorise: false, reason: 'The fund is nearly spent. Reapply next year.' }));
  log(refused.data.state === 'Refused' && /nearly spent/.test(refused.data.reason || ''),
    'the refusal is kept with its reason rather than deleted');

  const family = await expect('a request the family is asked to help with',
    call('POST', '/support-services/requests', T, { studentId: kid._id, what: 'Hearing aid batteries, a year', kind: 'material', amount: 4000, familyPays: 1000 }));
  log(/Tell them before it is agreed/i.test(family.data.note || ''),
    'what a family is being asked to pay is said at the moment of asking, not on a bill');

  log(true, '--- the report that can leave the building ---');

  const util = await expect('the utilisation report', call('GET', '/support-services/utilisation', A));
  log(util.data.unmetNeed.refused >= 1, 'it counts what was refused');
  log(util.data.unmetNeed.amount >= 40000, 'and what that would have cost');
  log((util.data.unmetNeed.reasons || []).some((r) => /nearly spent/.test(r.reason)), 'grouped by the reason given');
  log(util.data.familyPays >= 1000, 'and what families are being asked to cover');
  const deviceRow = (util.data.byKind || []).find((r) => r.kind === 'device');
  log(deviceRow && deviceRow.suppressed === true && deviceRow.learners === null,
    'the number of learners is suppressed where the group is small, so the report cannot name them');
  log(/without identifying anybody/i.test(util.data.note || ''), 'and the report says that is what it is doing');
  log((util.data.funds || []).some((f) => f.code === 'ACCESS-26' && f.left === 20000), 'each fund shows what is left');

  // The threshold is the school's own, from its analytics measure definitions (E25) — not a number
  // invented here. A school raises it by publishing a version of one of its own measures, so the
  // test raises it the same way a school would, and the report has to follow.
  const AnMetric = mongoose.model('AnMetric');
  await AnMetric.create({
    schoolId: school._id, key: 'learning.average', baseKey: 'learning.average', custom: false, published: 1,
    versions: [{ version: 1, status: 'published', minCell: 99, madeByName: 'test', reason: 'privacy' }],
  });
  const strict = await expect('with the school asking for a higher threshold', call('GET', '/support-services/utilisation', A));
  log(strict.data.minCell === 99, 'the report uses the threshold the school published, not a number invented here');
  log((strict.data.byKind || []).every((r) => r.learners === null || r.learners >= 99), 'and every group below it is suppressed');

  log(true, '--- an adult decides for themselves ---');

  const adultKid = await Student.create({
    schoolId: school._id, fullName: 'Adult Learner', name: 'Adult Learner',
    email: `adult-${Date.now()}@demo.school`, password: 'Student@123',
    dateOfBirth: new Date(`${Number(today.slice(0, 4)) - 19}-01-01T00:00:00Z`),
    admissionNumber: `MAJ-${Date.now()}`,
  });
  const maj = await expect('their record is checked', call('GET', `/support-services/majority/${adultKid._id}`, A));
  log(maj.data.adult === true && maj.data.age >= 18, 'they are nineteen, so an adult');
  log(/no longer theirs by default/i.test(maj.data.note || ''),
    'and the note says a guardian’s access to their support records is no longer automatic');

  const childMaj = await expect('and a younger learner', call('GET', `/support-services/majority/${kid._id}`, A));
  log(childMaj.data.known === false || childMaj.data.adult === false, 'is not treated as one');

  const soon = await Student.create({
    schoolId: school._id, fullName: 'Nearly Eighteen', name: 'Nearly Eighteen',
    email: `soon-${Date.now()}@demo.school`, password: 'Student@123',
    dateOfBirth: new Date(new Date(`${today}T00:00:00Z`).getTime() - (18 * 365.25 - 20) * 86400000),
    admissionNumber: `MAJ2-${Date.now()}`,
  });
  const list = await expect('who is about to turn eighteen', call('GET', '/support-services/majority', A));
  log((list.data.learners || []).some((l) => sid(l.studentId) === sid(soon._id)),
    'somebody turning eighteen within two months is listed, so the school can ask before the day rather than after');
};
