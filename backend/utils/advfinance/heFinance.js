// Higher-education fee questions that a school fee module does not answer.
//
// Three of them, and each is a dispute waiting to happen:
//
//   · how much a student gets back if they leave in week three (read from a published table,
//     never worked out at the counter);
//   · who actually owes the money when a sponsor is paying part of it;
//   · whether a student is clear to graduate, which must distinguish "owes money" from "owes
//     money that is somebody else's to pay".
const HeFinanceCalendar = require('../../models/HeFinanceCalendar');
const HeSponsorAward = require('../../models/HeSponsorAward');
const HeSponsor = require('../../models/HeSponsor');

const sid = (v) => (v == null ? '' : String(v));
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// What a student is owed back, from the table the school published before the term started.
//
// The published table is the authority. If none was published, this refuses to produce a figure
// rather than inventing one — a refund worked out from nothing is the thing a regulator asks about.
const refundFor = async (schoolId, { term, withdrawnOn, charges }) => {
  const cal = (await HeFinanceCalendar.find({ schoolId, term, state: 'Published' }))
    .sort((a, b) => String(b.publishedOn || '').localeCompare(String(a.publishedOn || '')))[0];
  if (!cal) {
    return { ok: false, why: `No refund table has been published for ${term}. Publish one before working out a refund, or two students who left in the same week will be treated differently.` };
  }

  const bands = (cal.bands || []).filter((b) => b.byDate).sort((a, b) => a.byDate.localeCompare(b.byDate));
  const band = bands.find((b) => withdrawnOn <= b.byDate);
  const percent = band ? Number(band.refundPercent) || 0 : 0;
  const never = new Set((cal.nonRefundable || []).map((n) => n.category).filter(Boolean));

  const lines = (charges || []).map((c) => {
    const held = never.has(c.category);
    const refund = held ? 0 : round2((Number(c.amount) || 0) * (percent / 100));
    return {
      title: c.title || '', category: c.category || '', paid: Number(c.amount) || 0,
      refund,
      kept: round2((Number(c.amount) || 0) - refund),
      reason: held ? `${c.category} is not refundable at any point` : (band ? band.label || `${percent}% band` : 'after the last refund date'),
    };
  });

  return {
    ok: true,
    term,
    withdrawnOn,
    band: band ? { byDate: band.byDate, percent, label: band.label || '' } : null,
    percent,
    lines,
    refund: round2(lines.reduce((n, l) => n + l.refund, 0)),
    kept: round2(lines.reduce((n, l) => n + l.kept, 0)),
    table: { term: cal.term, publishedOn: cal.publishedOn, publishedByName: cal.publishedByName },
    note: band ? '' : 'The last refund date for this term has passed, so nothing is refundable under the published table.',
  };
};

// Who owes what, once sponsors are taken into account. Returns both halves, because billing the
// family for a sponsor's share is the error this exists to prevent.
const splitFor = async (schoolId, studentId, { term, charges }) => {
  const awards = (await HeSponsorAward.find({ schoolId, studentId, state: 'Active' }))
    .filter((a) => (!a.fromTerm || !term || a.fromTerm <= term) && (!a.toTerm || !term || a.toTerm >= term));
  const sponsors = awards.length ? await HeSponsor.find({ _id: { $in: awards.map((a) => a.sponsorId) } }) : [];
  const byId = new Map(sponsors.map((s) => [sid(s._id), s]));

  const lines = (charges || []).map((c) => {
    const amount = Number(c.amount) || 0;
    const covering = awards.filter((a) => !(a.coversCategories || []).length || (c.category && a.coversCategories.includes(c.category)));
    let left = amount;
    const shares = [];
    for (const a of covering) {
      if (left <= 0) break;
      const want = a.percent ? round2(amount * (a.percent / 100)) : round2(Number(a.amountPerTerm) || 0);
      const share = Math.min(want, left);
      if (share <= 0) continue;
      const sponsor = byId.get(sid(a.sponsorId));
      shares.push({
        sponsorId: sid(a.sponsorId),
        sponsor: sponsor ? sponsor.name : '',
        reference: a.reference || '',
        amount: round2(share),
        payDays: sponsor ? sponsor.payDays : 30,
      });
      left = round2(left - share);
    }
    return { title: c.title || '', category: c.category || '', amount, sponsored: round2(amount - left), family: left, shares };
  });

  return {
    term: term || '',
    lines,
    family: round2(lines.reduce((n, l) => n + l.family, 0)),
    sponsored: round2(lines.reduce((n, l) => n + l.sponsored, 0)),
    sponsors: [...new Set(lines.flatMap((l) => l.shares.map((s) => s.sponsor)).filter(Boolean))],
    // A suspended award is not an ended one, and the school is usually carrying the risk.
    suspended: (await HeSponsorAward.find({ schoolId, studentId, state: 'Suspended' }))
      .map((a) => ({ sponsorId: sid(a.sponsorId), reference: a.reference || '', reason: a.stateReason || '' })),
  };
};

// Whether a student is clear to graduate. The distinction that matters: money the student owes,
// and money a sponsor owes on their behalf. Holding a degree over the second is punishing somebody
// for an organisation's accounts department, so they are reported apart and the decision is a
// person's.
const clearance = async (schoolId, studentId, { outstanding = [], holds = [] } = {}) => {
  const awards = await HeSponsorAward.find({ schoolId, studentId, state: { $in: ['Active', 'Suspended'] } });
  const sponsored = awards.length > 0;
  const own = outstanding.filter((o) => !o.sponsorId);
  const theirs = outstanding.filter((o) => o.sponsorId);
  const ownTotal = round2(own.reduce((n, o) => n + (Number(o.amount) || 0), 0));
  const sponsorTotal = round2(theirs.reduce((n, o) => n + (Number(o.amount) || 0), 0));
  return {
    studentId: sid(studentId),
    clear: ownTotal === 0 && !holds.length,
    owedByStudent: ownTotal,
    owedBySponsor: sponsorTotal,
    sponsored,
    holds,
    lines: { student: own, sponsor: theirs },
    note: sponsorTotal > 0
      ? 'Part of what is outstanding is a sponsor’s to pay. Whether that holds up a degree is a decision for the school, not something this works out — the two totals are kept apart so it can be made knowingly.'
      : '',
  };
};

module.exports = { refundFor, splitFor, clearance, round2 };
