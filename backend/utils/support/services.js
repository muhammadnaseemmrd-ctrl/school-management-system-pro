// Whether the support a school agreed to is actually being delivered, and what it could not afford.
//
// Both questions are asked of a school from outside — by a family, by a grant body, by an
// inspection — and neither can be answered from the plan alone. The plan says what was promised;
// the sessions say what happened. The gap between them is the only number that matters, and it is
// the one nobody can produce by hand.
const ServiceCommitment = require('../../models/ServiceCommitment');
const ServiceSession = require('../../models/ServiceSession');
const SpecialistProvider = require('../../models/SpecialistProvider');
const SupportSpend = require('../../models/SupportSpend');
const SupportFunding = require('../../models/SupportFunding');
const Student = require('../../models/Student');

const sid = (v) => (v == null ? '' : String(v));
const dayAdd = (key, n) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

// How many sessions a commitment should have produced between two dates. Deliberately plain
// arithmetic on whole periods: a fortnightly commitment over ten days owes one session, not 1.43,
// because a report that says "0.43 sessions short" is a report nobody acts on.
const PERIOD_DAYS = { week: 7, fortnight: 14, month: 30, term: 90 };

const dueBetween = (commitment, from, to) => {
  const start = commitment.startsOn && commitment.startsOn > from ? commitment.startsOn : from;
  const end = commitment.endsOn && commitment.endsOn < to ? commitment.endsOn : to;
  if (end < start) return 0;
  const days = Math.floor((new Date(`${end}T00:00:00Z`) - new Date(`${start}T00:00:00Z`)) / 86400000) + 1;
  const per = PERIOD_DAYS[commitment.sessionsPer] || 7;
  return Math.floor(days / per) * (commitment.sessionsCount || 1);
};

// Delivered against agreed, per commitment (INC-114). A missed session is counted separately from
// one the school cancelled, because they are different failures and only one of them is the
// school's.
const fidelity = async (schoolId, { studentId = null, from, to } = {}) => {
  const q = { schoolId, state: { $in: ['Agreed', 'Paused'] } };
  if (studentId) q.studentId = studentId;
  const commitments = await ServiceCommitment.find(q);
  const sq = { schoolId };
  if (studentId) sq.studentId = studentId;
  const sessions = (await ServiceSession.find(sq)).filter((s) => s.onDate >= from && s.onDate <= to);

  const rows = commitments.map((c) => {
    const mine = sessions.filter((s) => sid(s.commitmentId) === sid(c._id));
    const delivered = mine.filter((s) => s.state === 'Delivered');
    const minutes = delivered.reduce((n, s) => n + (s.minutes || 0), 0);
    const due = dueBetween(c, from, to);
    const owedMinutes = due * (c.minutesEach || 0);
    return {
      commitmentId: sid(c._id),
      studentId: sid(c.studentId),
      service: c.service,
      agreed: `${c.sessionsCount || 1} a ${c.sessionsPer}, ${c.minutesEach} minutes`,
      due,
      delivered: delivered.length,
      shortBy: Math.max(0, due - delivered.length),
      minutesDelivered: minutes,
      minutesOwed: owedMinutes,
      cancelledBySchool: mine.filter((s) => s.state === 'Cancelled' && s.reasonSide === 'school').length,
      cancelledByProvider: mine.filter((s) => s.state === 'Cancelled' && s.reasonSide === 'provider').length,
      missedByFamily: mine.filter((s) => s.state === 'Missed' && ['family', 'learner'].includes(s.reasonSide)).length,
      paused: c.state === 'Paused',
    };
  });

  return {
    from,
    to,
    commitments: rows.length,
    // Short of what was agreed, and the school's own cancellations are the part it can fix.
    shortfall: rows.filter((r) => r.shortBy > 0),
    rows,
    // Said rather than implied: this counts sessions, and says nothing about whether they helped.
    note: 'This counts what was agreed against what was delivered. It is a record of attendance and nothing more — it does not measure whether the support worked.',
  };
};

// A provider may only be booked for a service inside their approved scope, and only while their
// registration is current. Returned as a reason rather than a boolean so a screen can say why.
const bookable = (provider, service, today) => {
  if (!provider) return 'That provider does not exist.';
  if (provider.state !== 'Active') return `${provider.name} is ${provider.state.toLowerCase()} and cannot be booked.`;
  if (!(provider.scope || []).includes(service)) {
    return `${provider.name} is not approved for ${service}. Their approved scope is ${(provider.scope || []).join(', ') || 'empty'}.`;
  }
  if (provider.registrationExpires && today && provider.registrationExpires < today) {
    return `${provider.name}'s registration lapsed on ${provider.registrationExpires}, so they cannot be booked until it is renewed.`;
  }
  return '';
};

// What an outside provider may read of a case. The narrowest setting is the default, and the
// widest still never includes the family's private account of their child.
const caseViewFor = (provider, plan) => {
  if (!plan) return null;
  const base = {
    studentName: plan.studentName,
    adjustments: (plan.adjustments || []).map((a) => ({ id: a.id, detail: a.detail })),
    classroomNote: plan.classroomNote || '',
  };
  if (!provider || provider.caseAccess === 'adjustments-only') return base;
  if (provider.caseAccess === 'plan-goals') {
    return { ...base, goals: (plan.goals || []).map((g) => ({ text: g.text, state: g.state })) };
  }
  return {
    ...base,
    goals: (plan.goals || []).map((g) => ({ text: g.text, state: g.state, note: g.note })),
    needs: plan.needs || [],
    summary: plan.summary || '',
    // The family's own words about their child stay with the family and the plan team, whatever
    // access an outside provider has been given.
    diagnosisNote: undefined,
  };
};

// ── money ───────────────────────────────────────────────────────────────────

// The school's own suppression threshold, read from where the school actually sets it: the
// analytics measure definitions (E25), one per school and key, each version published by a second
// administrator. The highest threshold in force wins — a school that set 10 anywhere has said it
// wants 10, and this report is no place to give it less.
const minCellFor = async (schoolId) => {
  try {
    const defs = await require('../analytics/catalog').definitions(schoolId);
    const set = [...defs.values()].map((d) => Number(d.minCell)).filter((n) => Number.isFinite(n) && n > 0);
    return set.length ? Math.max(...set) : 5;
  } catch (e) { return 5; }
};

// What was spent and, more to the point, what was asked for and refused.
//
// Reported in totals with small groups suppressed, so the report can be shown to a board or a
// funder without naming a child. A school with two refused requests would otherwise be publishing
// those two children.
const utilisation = async (schoolId, { from, to } = {}) => {
  const minCell = await minCellFor(schoolId);
  const spends = (await SupportSpend.find({ schoolId }))
    .filter((s) => !from || !s.requestedOn || (s.requestedOn >= from && s.requestedOn <= to));
  const funds = await SupportFunding.find({ schoolId });

  const byKind = {};
  for (const s of spends) {
    const k = s.kind || 'other';
    byKind[k] = byKind[k] || { kind: k, requested: 0, authorised: 0, refused: 0, amountAuthorised: 0, amountRefused: 0, learners: new Set() };
    byKind[k].requested += 1;
    if (s.studentId) byKind[k].learners.add(sid(s.studentId));
    if (['Authorised', 'Delivered'].includes(s.state)) { byKind[k].authorised += 1; byKind[k].amountAuthorised += s.amount || 0; }
    if (s.state === 'Refused') { byKind[k].refused += 1; byKind[k].amountRefused += s.amount || 0; }
  }

  const rows = Object.values(byKind).map((r) => {
    const learners = r.learners.size;
    const small = learners > 0 && learners < minCell;
    return {
      kind: r.kind,
      requested: r.requested,
      authorised: r.authorised,
      refused: r.refused,
      amountAuthorised: r.amountAuthorised,
      amountRefused: r.amountRefused,
      // Suppressed rather than rounded: a count of 2 with an amount beside it identifies people.
      learners: small ? null : learners,
      suppressed: small,
    };
  }).sort((a, b) => b.requested - a.requested);

  const refusedReasons = {};
  for (const s of spends.filter((x) => x.state === 'Refused')) {
    const why = (s.reason || 'no reason recorded').slice(0, 120);
    refusedReasons[why] = (refusedReasons[why] || 0) + 1;
  }

  return {
    from: from || '', to: to || '', minCell,
    funds: funds.map((f) => {
      const committed = spends
        .filter((s) => sid(s.fundingId) === sid(f._id) && ['Authorised', 'Delivered'].includes(s.state))
        .reduce((n, s) => n + (s.amount || 0), 0);
      return { code: f.code, title: f.title, source: f.source, amount: f.amount, committed, left: (f.amount || 0) - committed, restricted: f.restricted };
    }),
    byKind: rows,
    // The half of the report a school is rarely able to produce.
    unmetNeed: {
      refused: spends.filter((s) => s.state === 'Refused').length,
      amount: spends.filter((s) => s.state === 'Refused').reduce((n, s) => n + (s.amount || 0), 0),
      reasons: Object.entries(refusedReasons).map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    },
    familyPays: spends.reduce((n, s) => n + (s.familyPays || 0), 0),
    note: `Groups smaller than ${minCell} learners are shown without a count, so this can be read outside the school without identifying anybody.`,
  };
};

// An invoice is matched against a service that actually happened, not against the agreement
// (INC-172). An invoice for sessions nobody delivered is the thing this is for.
const matchInvoice = async (schoolId, spend, { ref, amount, from, to }) => {
  if (!spend.commitmentId) return { matched: false, why: 'This request is not for a service, so there are no sessions to match against.' };
  const sessions = (await ServiceSession.find({ schoolId, commitmentId: spend.commitmentId }))
    .filter((s) => s.state === 'Delivered' && (!from || s.onDate >= from) && (!to || s.onDate <= to));
  const minutes = sessions.reduce((n, s) => n + (s.minutes || 0), 0);
  return {
    matched: sessions.length > 0,
    sessions: sessions.length,
    minutes,
    ref,
    amount,
    why: sessions.length
      ? `${sessions.length} delivered session${sessions.length === 1 ? '' : 's'}, ${minutes} minutes.`
      : 'No delivered sessions in that period, so there is nothing to pay for yet.',
  };
};

// ── age of majority ─────────────────────────────────────────────────────────

// A learner who has reached adulthood decides for themselves (INC-165).
//
// This is not a cosmetic change. Guardian access to a support plan, a therapy record and a
// communication passport is granted because the person is a child; it does not become theirs to
// keep. So the answer here is not "the guardian is removed" — the school cannot know the family's
// arrangements — but "the default no longer applies, and somebody has to ask".
const ADULT_AT = 18;

const ageOn = (dob, onKey) => {
  if (!dob || !onKey) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const on = new Date(`${onKey}T00:00:00Z`);
  let age = on.getUTCFullYear() - d.getUTCFullYear();
  const m = on.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
};

const majority = async (schoolId, studentId, today) => {
  const s = await Student.findById(studentId);
  if (!s || sid(s.schoolId) !== sid(schoolId)) return null;
  const age = ageOn(s.dateOfBirth, today);
  if (age == null) return { known: false, adult: false, note: 'No date of birth is recorded, so this cannot be worked out.' };
  const adult = age >= ADULT_AT;
  return {
    known: true,
    age,
    adult,
    note: adult
      ? 'This learner is an adult. A guardian’s access to their support records is no longer theirs by default, and the learner decides who may see them.'
      : '',
  };
};

// Who is about to turn 18, so a school can ask before the day rather than after.
const reachingMajority = async (schoolId, today, { days = 60 } = {}) => {
  const until = dayAdd(today, days);
  const students = await Student.find({ schoolId });
  const out = [];
  for (const s of students) {
    if (!s.dateOfBirth) continue;
    const now = ageOn(s.dateOfBirth, today);
    const then = ageOn(s.dateOfBirth, until);
    if (now !== null && then !== null && now < ADULT_AT && then >= ADULT_AT) {
      out.push({ studentId: sid(s._id), name: s.name || s.fullName || '', turns18On: new Date(s.dateOfBirth).toISOString().slice(5, 10) });
    }
  }
  return { today, until, learners: out };
};

module.exports = {
  PERIOD_DAYS, dueBetween, fidelity, bookable, caseViewFor,
  utilisation, matchInvoice, minCellFor,
  ADULT_AT, ageOn, majority, reachingMajority,
};
