// Working out tax on a charge, at the rate that was in force when the charge was raised.
//
// The one thing this gets right that a percentage field does not: a rate change is not
// retroactive. A fee billed in June when sales tax on services was 13% is a 13% charge, and stays
// one after the rate moves to 15% in July. A school that stores a single `taxPercent` reprints
// June's invoice at 15% and cannot explain the difference to anybody.
//
// Nothing here files a return or talks to a revenue authority. It computes figures and shows the
// working, so the person who does file one can check it.
const AcTaxRegime = require('../../models/AcTaxRegime');
const AcTaxExemption = require('../../models/AcTaxExemption');

const sid = (v) => (v == null ? '' : String(v));
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// The rate in force on a day. Bands are open-ended at both ends, so the newest band whose start
// has passed and whose end has not wins.
const rateOn = (regime, onKey) => {
  const bands = (regime.rates || [])
    .filter((r) => (!r.effectiveFrom || onKey >= r.effectiveFrom) && (!r.effectiveTo || onKey <= r.effectiveTo))
    .sort((a, b) => String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')));
  return bands.length ? Number(bands[0].percent) || 0 : null;
};

// Whether something is exempt, and why. The reason travels with the answer, because "why was this
// one not taxed" is the first question an audit asks.
const exemptionFor = (exemptions, { regimeId, category, studentId, onKey }) => {
  const live = (exemptions || []).filter((e) => {
    if (e.state !== 'Active') return false;
    if (sid(e.regimeId) !== sid(regimeId)) return false;
    if (e.effectiveFrom && onKey < e.effectiveFrom) return false;
    // An expired certificate stops exempting on its own, rather than needing somebody to notice.
    if (e.effectiveTo && onKey > e.effectiveTo) return false;
    return true;
  });
  return live.find((e) => {
    if (e.scope === 'category') return e.category && category && e.category === category;
    if (e.scope === 'student') return studentId && sid(e.studentId) === sid(studentId);
    return false;
  }) || null;
};

// Tax on a set of charges, line by line, with the working shown.
//
// `inclusive` matters: a 13% tax inside a price of 113 is 13, not 14.69. Getting that backwards
// overstates revenue and understates the liability, which is the direction that gets noticed late.
const taxFor = async (schoolId, { lines, onKey, studentId = null, category = null }) => {
  const regimes = (await AcTaxRegime.find({ schoolId, state: 'Active' }))
    .filter((r) => r.kind === 'sales');
  const exemptions = await AcTaxExemption.find({ schoolId, state: 'Active' });

  const out = [];
  for (const line of (lines || [])) {
    const cat = line.category || category || '';
    const gross = Number(line.amount) || 0;
    const applied = [];
    for (const regime of regimes) {
      const scoped = !(regime.appliesTo || []).length || (cat && regime.appliesTo.includes(cat));
      if (!scoped) continue;
      const percent = rateOn(regime, onKey);
      if (percent === null) continue;
      const exempt = exemptionFor(exemptions, { regimeId: regime._id, category: cat, studentId, onKey });
      if (exempt) {
        applied.push({
          regime: regime.code, authority: regime.authority, percent, tax: 0,
          exempt: true, exemptReason: exempt.reason, certificateRef: exempt.certificateRef || '',
        });
        continue;
      }
      // Inside the price, or on top of it.
      const tax = regime.inclusive
        ? round2(gross - (gross / (1 + percent / 100)))
        : round2(gross * (percent / 100));
      applied.push({ regime: regime.code, authority: regime.authority, percent, tax, exempt: false, inclusive: !!regime.inclusive });
    }
    const tax = round2(applied.reduce((n, a) => n + a.tax, 0));
    const anyInclusive = applied.some((a) => a.inclusive && !a.exempt);
    out.push({
      title: line.title || '',
      category: cat,
      gross,
      net: anyInclusive ? round2(gross - tax) : gross,
      tax,
      total: anyInclusive ? gross : round2(gross + tax),
      applied,
    });
  }

  return {
    onKey,
    lines: out,
    net: round2(out.reduce((n, l) => n + l.net, 0)),
    tax: round2(out.reduce((n, l) => n + l.tax, 0)),
    total: round2(out.reduce((n, l) => n + l.total, 0)),
    // Named so the person filing a return knows which authorities are involved.
    authorities: [...new Set(out.flatMap((l) => l.applied.filter((a) => !a.exempt && a.tax).map((a) => a.authority || a.regime)))],
    note: 'Figures computed from the rates in force on this date. Nothing here is filed with any authority.',
  };
};

// Tax collected per regime over a period: the workpaper somebody takes to an accountant.
const workpaper = async (schoolId, { from, to, documents }) => {
  const regimes = await AcTaxRegime.find({ schoolId });
  const byRegime = new Map();
  for (const doc of (documents || [])) {
    for (const line of (doc.lines || [])) {
      for (const a of (line.applied || [])) {
        if (!byRegime.has(a.regime)) {
          const r = regimes.find((x) => x.code === a.regime);
          byRegime.set(a.regime, {
            regime: a.regime, authority: a.authority || '', registrationNo: r?.registrationNo || '',
            taxable: 0, exemptAmount: 0, tax: 0, documents: 0, exemptions: [],
          });
        }
        const row = byRegime.get(a.regime);
        if (a.exempt) {
          row.exemptAmount = Math.round((row.exemptAmount + line.gross) * 100) / 100;
          if (a.exemptReason && !row.exemptions.includes(a.exemptReason)) row.exemptions.push(a.exemptReason);
        } else {
          row.taxable = Math.round((row.taxable + line.net) * 100) / 100;
          row.tax = Math.round((row.tax + a.tax) * 100) / 100;
        }
      }
    }
    for (const row of byRegime.values()) row.documents += 0;
  }
  return {
    from, to,
    rows: [...byRegime.values()],
    note: 'A workpaper, not a return. Somebody has to check it and file it.',
  };
};

// When each regime's next filing falls due. A compliance calendar a school can actually read,
// rather than a date everybody remembers in the wrong month.
const calendar = async (schoolId, todayKey, { months = 6 } = {}) => {
  const regimes = await AcTaxRegime.find({ schoolId, state: 'Active' });
  const out = [];
  const today = new Date(`${todayKey}T00:00:00Z`);
  for (const r of regimes) {
    const every = r.filing?.every || 'month';
    const day = Math.min(28, Math.max(1, Number(r.filing?.dueDayOfMonth) || 15));
    const step = every === 'month' ? 1 : (every === 'quarter' ? 3 : 12);
    for (let i = 0; i < Math.ceil(months / step); i += 1) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + (i * step), day));
      if (d < today) continue;
      out.push({
        regime: r.code, authority: r.authority, kind: r.kind,
        dueOn: d.toISOString().slice(0, 10),
        covers: every === 'month' ? 'the previous month' : (every === 'quarter' ? 'the previous quarter' : 'the previous year'),
        note: r.filing?.note || '',
      });
    }
  }
  return out.sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 40);
};

module.exports = { rateOn, exemptionFor, taxFor, workpaper, calendar, round2 };
