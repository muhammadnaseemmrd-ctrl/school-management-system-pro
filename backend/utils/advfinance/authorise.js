// Who may authorise an outgoing, up to how much, and how many people are needed.
//
// The product already enforces that whoever prepares a payment does not approve it. This answers
// the next question a school with several administrators asks on day one: the office manager
// signs off stationery, the principal is needed for a pay run, and above some figure two people
// have to agree.
//
// Two properties are deliberate. A school with no matrix at all is **not** unlimited — it falls
// back to the existing single-approver rule, so turning the feature on is what tightens things
// rather than what loosens them. And a rule with no ceiling has to be written as one, so nobody
// gets an unlimited mandate by leaving a field blank.
const AcAuthMatrix = require('../../models/AcAuthMatrix');

const sid = (v) => (v == null ? '' : String(v));

// The rules that could cover this person and this amount.
const rulesFor = async (schoolId, { kind, amount }) => {
  const all = await AcAuthMatrix.find({ schoolId, active: true });
  return all.filter((r) => (r.kind === kind || r.kind === 'any')
    && Number(amount) >= (Number(r.minAmount) || 0)
    && (!Number(r.maxAmount) || Number(amount) <= Number(r.maxAmount)));
};

// Whether this person may authorise it, and what else is needed.
//
// `approvedBy` is who has already signed, so the answer accounts for a second signature already
// collected. The preparer is excluded here as well as upstream, because a rule that says
// "two approvers" is satisfied by two people, not by the same person twice.
const check = async (schoolId, { kind = 'any', amount = 0, role, userId, preparedById, approvedBy = [] }) => {
  const matrix = await AcAuthMatrix.find({ schoolId, active: true });
  if (!matrix.length) {
    return { configured: false, may: true, needed: 1, have: approvedBy.length, why: '' };
  }

  if (preparedById && sid(preparedById) === sid(userId)) {
    return { configured: true, may: false, needed: 0, have: 0, why: 'Whoever prepared this cannot be the one who approves it.' };
  }

  const candidates = await rulesFor(schoolId, { kind, amount });
  if (!candidates.length) {
    // Nothing covers this amount, which usually means the top band has a ceiling and this is above
    // it. Said as a gap in the rules rather than as a refusal of this person.
    const top = matrix
      .filter((r) => r.kind === kind || r.kind === 'any')
      .reduce((m, r) => Math.max(m, Number(r.maxAmount) || Infinity), 0);
    return {
      configured: true, may: false, needed: 0, have: approvedBy.length,
      why: Number.isFinite(top)
        ? `No rule covers ${amount}. The highest band for this kind stops at ${top}, so somebody has to widen it before this can be approved.`
        : `No rule covers ${amount} for this kind of payment.`,
    };
  }

  const mine = candidates.filter((r) => (r.userId ? sid(r.userId) === sid(userId) : r.role === role));
  if (!mine.length) {
    const who = [...new Set(candidates.map((r) => r.userName || r.role))];
    return {
      configured: true, may: false, needed: 0, have: approvedBy.length,
      why: `${amount} needs ${who.join(' or ')}.`,
    };
  }

  // Where several rules fit, the one asking for the most signatures wins: a school that wrote a
  // stricter rule meant it.
  const needed = Math.max(...mine.map((r) => Math.max(1, Number(r.approversNeeded) || 1)));
  const already = [...new Set((approvedBy || []).map(sid).filter((x) => x !== sid(userId)))];
  const have = already.length + 1;      // this person, were they to sign now
  return {
    configured: true,
    may: true,
    needed,
    have,
    complete: have >= needed,
    why: have >= needed ? '' : `${needed} people have to agree to ${amount}. After you, ${needed - have} more.`,
  };
};

// What the matrix says, as a table somebody can read and check.
const describe = async (schoolId) => {
  const all = await AcAuthMatrix.find({ schoolId });
  return all
    .map((r) => ({
      _id: r._id, kind: r.kind, who: r.userName || r.role,
      from: Number(r.minAmount) || 0,
      to: Number(r.maxAmount) || null,
      approversNeeded: Math.max(1, Number(r.approversNeeded) || 1),
      active: r.active,
      // The honest reading of a blank ceiling.
      unlimited: !Number(r.maxAmount),
    }))
    .sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || a.from - b.from);
};

// Gaps and overlaps in the bands, which is how a matrix stops working without anybody noticing.
const audit = async (schoolId) => {
  const all = (await AcAuthMatrix.find({ schoolId, active: true }));
  const byKind = {};
  for (const r of all) {
    byKind[r.kind] = byKind[r.kind] || [];
    byKind[r.kind].push({ from: Number(r.minAmount) || 0, to: Number(r.maxAmount) || Infinity, who: r.userName || r.role });
  }
  const problems = [];
  for (const [kind, bands] of Object.entries(byKind)) {
    const sorted = [...bands].sort((a, b) => a.from - b.from);
    if (sorted.length && sorted[0].from > 0) {
      problems.push({ kind, kindOf: 'gap', why: `Nothing covers ${kind} below ${sorted[0].from}.` });
    }
    for (let i = 0; i + 1 < sorted.length; i += 1) {
      if (sorted[i].to < sorted[i + 1].from - 0.01) {
        problems.push({ kind, kindOf: 'gap', why: `Nothing covers ${kind} between ${sorted[i].to} and ${sorted[i + 1].from}.` });
      }
    }
    if (!sorted.some((b) => b.to === Infinity)) {
      const top = Math.max(...sorted.map((b) => b.to));
      problems.push({ kind, kindOf: 'ceiling', why: `Nothing covers ${kind} above ${top}. A payment larger than that cannot be approved at all until somebody widens a band.` });
    }
  }
  return { problems, kinds: Object.keys(byKind) };
};

module.exports = { rulesFor, check, describe, audit };
