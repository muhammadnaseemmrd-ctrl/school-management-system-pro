// Converting between currencies, and recognising the gain or loss that conversion produces.
//
// Two different things get confused here, so they are named apart:
//
//   · a **realised** difference happens when money actually moves. A fee billed at 280 to the
//     dollar and paid at 290 produced a real gain of ten rupees per dollar, and it belongs in the
//     books on the day it was paid.
//   · an **unrealised** difference is what an outstanding balance would be worth if it settled
//     today. Nothing has moved. It is reported so the figures are honest at a period end, and
//     reversed when the balance actually settles — otherwise the gain is counted twice.
//
// A school that treats the second as the first overstates income and then has to explain why the
// money never arrived.
const AcCurrency = require('../../models/AcCurrency');
const AcRate = require('../../models/AcRate');

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const baseOf = async (schoolId) => {
  const base = await AcCurrency.findOne({ schoolId, isBase: true });
  return base ? base.code : 'PKR';
};

// The rate for a currency on a day: the one filed for that day, or the most recent one before it.
// A rate is never guessed forward from a later day — using tomorrow's rate for today's conversion
// is how a month's figures stop reproducing.
const rateOn = async (schoolId, code, onKey) => {
  const base = await baseOf(schoolId);
  if (String(code).toUpperCase() === base) return { rate: 1, onDate: onKey, code: base, base, exact: true };
  const all = (await AcRate.find({ schoolId, code: String(code).toUpperCase() }))
    .filter((r) => !r.supersedes || true);
  // A correction supersedes an earlier rate for the same day; the superseding one is the later row.
  const byDay = new Map();
  for (const r of all.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) byDay.set(r.onDate, r);
  const usable = [...byDay.values()].filter((r) => r.onDate <= onKey).sort((a, b) => b.onDate.localeCompare(a.onDate));
  if (!usable.length) return { rate: null, onDate: '', code: String(code).toUpperCase(), base, exact: false };
  const hit = usable[0];
  return { rate: Number(hit.rate), onDate: hit.onDate, code: hit.code, base, exact: hit.onDate === onKey, source: hit.source };
};

// Into the school's own currency. Returns the working, because somebody will ask.
const toBase = async (schoolId, amount, code, onKey) => {
  const r = await rateOn(schoolId, code, onKey);
  if (r.rate === null) {
    return { ok: false, why: `No rate has been filed for ${r.code} on or before ${onKey}, so this cannot be converted.`, base: r.base };
  }
  return {
    ok: true,
    amount: round2(Number(amount) * r.rate),
    rate: r.rate,
    rateDate: r.onDate,
    exact: r.exact,
    base: r.base,
    // Said when it matters: a conversion at a stale rate is still a conversion, but the person
    // reading the figure should know which day it came from.
    note: r.exact ? '' : `Converted at the rate filed for ${r.onDate}, the most recent before ${onKey}.`,
  };
};

// The difference a settlement actually produced. Positive is a gain to the school.
const realised = async (schoolId, { amount, code, billedOn, settledOn }) => {
  const then = await rateOn(schoolId, code, billedOn);
  const now = await rateOn(schoolId, code, settledOn);
  if (then.rate === null || now.rate === null) {
    return { ok: false, why: `A rate is missing for ${String(code).toUpperCase()} on ${then.rate === null ? billedOn : settledOn}.` };
  }
  const billedBase = round2(Number(amount) * then.rate);
  const settledBase = round2(Number(amount) * now.rate);
  return {
    ok: true,
    base: then.base,
    amount: Number(amount),
    code: String(code).toUpperCase(),
    billedOn, billedRate: then.rate, billedBase,
    settledOn, settledRate: now.rate, settledBase,
    difference: round2(settledBase - billedBase),
    direction: settledBase === billedBase ? 'none' : (settledBase > billedBase ? 'gain' : 'loss'),
    kind: 'realised',
  };
};

// What outstanding balances would be worth if they settled today. Reported, not posted as income.
const unrealised = async (schoolId, balances, onKey) => {
  const base = await baseOf(schoolId);
  const rows = [];
  for (const b of (balances || [])) {
    const code = String(b.code || base).toUpperCase();
    if (code === base) continue;                       // nothing to revalue
    const then = await rateOn(schoolId, code, b.billedOn || onKey);
    const now = await rateOn(schoolId, code, onKey);
    if (then.rate === null || now.rate === null) {
      rows.push({ ref: b.ref || '', code, amount: b.amount, skipped: true, why: 'A rate is missing for this currency.' });
      continue;
    }
    const atBill = round2(Number(b.amount) * then.rate);
    const atToday = round2(Number(b.amount) * now.rate);
    rows.push({
      ref: b.ref || '', code, amount: Number(b.amount),
      billedOn: b.billedOn || onKey, billedRate: then.rate, carriedAt: atBill,
      todayRate: now.rate, wouldBe: atToday,
      difference: round2(atToday - atBill),
      direction: atToday === atBill ? 'none' : (atToday > atBill ? 'gain' : 'loss'),
    });
  }
  const total = round2(rows.filter((r) => !r.skipped).reduce((n, r) => n + r.difference, 0));
  return {
    onKey, base, rows, total,
    kind: 'unrealised',
    // The sentence that stops this being read as income.
    note: 'Nothing has moved. This is what the outstanding balances would be worth if they settled today, and it is reversed when they actually settle — otherwise the same gain is counted twice.',
  };
};

// What the school holds, by currency, converted for comparison. The liquidity question.
const positions = async (schoolId, holdings, onKey) => {
  const base = await baseOf(schoolId);
  const rows = [];
  for (const h of (holdings || [])) {
    const code = String(h.code || base).toUpperCase();
    const c = await toBase(schoolId, h.amount, code, onKey);
    rows.push({
      account: h.account || '', code, amount: Number(h.amount) || 0,
      inBase: c.ok ? c.amount : null, rate: c.ok ? c.rate : null,
      why: c.ok ? '' : c.why,
    });
  }
  return {
    onKey, base, rows,
    total: round2(rows.filter((r) => r.inBase !== null).reduce((n, r) => n + r.inBase, 0)),
    unconverted: rows.filter((r) => r.inBase === null).length,
  };
};

module.exports = { baseOf, rateOn, toBase, realised, unrealised, positions, round2 };
