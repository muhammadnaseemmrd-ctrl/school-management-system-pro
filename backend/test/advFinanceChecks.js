// Tax, currency, authorisation limits and higher-education fees (M08).
//
// Each of these holds down an arithmetic or policy decision that is easy to get backwards and
// expensive when you do:
//
//   · a tax rate change is not retroactive, so June's invoice stays a June-rate invoice;
//   · tax inside a price is not the same number as tax on top of it;
//   · an unrealised exchange difference is reported, never posted as income;
//   · a refund comes from the table the school published, or no figure is produced at all;
//   · a sponsor's unpaid share and a student's own debt are kept apart, because holding a degree
//     over the first is punishing somebody for an organisation's accounts department.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher;
  const School = mongoose.model('School');
  const Student = mongoose.model('Student');
  const AcRate = mongoose.model('AcRate');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));
  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const dayAdd = (n) => new Date(new Date(`${today}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
  const students = await Student.find({ schoolId: school._id });
  const kid = students[0];

  const notAdmin = await call('GET', '/adv-finance/meta', T);
  log(notAdmin.status === 403, 'a teacher has no access: this decides what families are billed and who may release money');

  const meta = await expect('the vocabulary', call('GET', '/adv-finance/meta', A));
  log(/Nothing here is filed with any authority/i.test(meta.data.notes?.filing || ''),
    'and the product says plainly that it files nothing with any authority');
  log(/never posted as income/i.test(meta.data.notes?.revaluation || ''), 'and that a revaluation is not income');

  log(true, '--- a tax rate change is not retroactive ---');

  const overlap = await call('POST', '/adv-finance/tax/regimes', A, {
    code: 'SRB-OVERLAP', title: 'Overlapping bands', kind: 'sales', authority: 'Sindh Revenue Board',
    rates: [{ percent: 13, effectiveFrom: '2024-07-01' }, { percent: 15, effectiveFrom: '2026-07-01' }],
  });
  log(overlap.status === 400 && /which row was read first/i.test(overlap.data.message || ''),
    'two bands covering one day are refused, because the tax would depend on which row was read first');

  const regime = await expect('the provincial sales tax on services', call('POST', '/adv-finance/tax/regimes', A, {
    code: 'SRB-SST', title: 'Sindh sales tax on services', kind: 'sales', level: 'provincial',
    authority: 'Sindh Revenue Board', province: 'Sindh', registrationNo: 'S1234567-8',
    appliesTo: ['transport', 'hostel'],
    rates: [
      { percent: 13, effectiveFrom: '2024-07-01', effectiveTo: '2026-06-30' },
      { percent: 15, effectiveFrom: '2026-07-01' },
    ],
    filing: { every: 'month', dueDayOfMonth: 18 },
  }));

  const june = await expect('a transport charge billed in June 2026',
    call('POST', '/adv-finance/tax/quote', A, { on: '2026-06-15', lines: [{ title: 'Bus', category: 'transport', amount: 1000 }] }));
  log(june.data.tax === 130, 'is taxed at 13%, the rate in force then');
  const august = await expect('the same charge billed in August',
    call('POST', '/adv-finance/tax/quote', A, { on: '2026-08-15', lines: [{ title: 'Bus', category: 'transport', amount: 1000 }] }));
  log(august.data.tax === 150, 'is taxed at 15%, so reprinting June does not silently re-rate it');
  log((june.data.authorities || []).includes('Sindh Revenue Board'), 'and the authority is named, so the filer knows where it goes');

  const tuition = await expect('tuition, which this regime does not cover',
    call('POST', '/adv-finance/tax/quote', A, { on: '2026-08-15', lines: [{ title: 'Tuition', category: 'tuition', amount: 5000 }] }));
  log(tuition.data.tax === 0, 'is untaxed, because the regime says what it applies to');

  log(true, '--- tax inside a price is not tax on top of it ---');

  await expect('a regime whose rate is already in the price', call('POST', '/adv-finance/tax/regimes', A, {
    code: 'INC-13', title: 'Inclusive thirteen', kind: 'sales', authority: 'Test',
    appliesTo: ['store'], inclusive: true, rates: [{ percent: 13, effectiveFrom: '2020-01-01' }],
  }));
  const inc = await expect('a store sale of 113', call('POST', '/adv-finance/tax/quote', A,
    { on: today, lines: [{ title: 'Books', category: 'store', amount: 113 }] }));
  log(inc.data.tax === 13, '13% inside 113 is 13, not 14.69');
  log(inc.data.net === 100 && inc.data.total === 113, 'and the net is 100 with the total unchanged, so revenue is not overstated');

  log(true, '--- an exemption, with its reason and its expiry ---');

  const noReason = await call('POST', '/adv-finance/tax/exemptions', A, { regimeId: regime.data._id, scope: 'category', category: 'transport' });
  log(noReason.status === 400 && /why/i.test(noReason.data.message || ''),
    'an exemption with no reason is refused: it is the first thing an audit asks');

  const ex = await expect('a learner is exempt on a certificate', call('POST', '/adv-finance/tax/exemptions', A, {
    regimeId: regime.data._id, scope: 'student', studentId: kid._id,
    reason: 'Diplomatic exemption certificate', certificateRef: 'DX-2026-44',
    effectiveFrom: dayAdd(-30), effectiveTo: dayAdd(-1),
  }));
  log(!!ex.data.exemption._id, 'it is recorded');

  const openEnded = await expect('one with no end date', call('POST', '/adv-finance/tax/exemptions', A, {
    regimeId: regime.data._id, scope: 'category', category: 'hostel', reason: 'Charity exemption',
  }));
  log(/record it/i.test(openEnded.data.note || ''),
    'and an exemption with no expiry is flagged, because a certificate nobody renewed should stop exempting');

  const lapsedToday = await expect('the learner is billed today, after the certificate ran out',
    call('POST', '/adv-finance/tax/quote', A, { on: today, studentId: kid._id, lines: [{ title: 'Bus', category: 'transport', amount: 1000 }] }));
  log(lapsedToday.data.tax === 150, 'the expired exemption no longer applies, without anybody having to notice');

  const whileValid = await expect('and billed while it was valid',
    call('POST', '/adv-finance/tax/quote', A, { on: dayAdd(-10), studentId: kid._id, lines: [{ title: 'Bus', category: 'transport', amount: 1000 }] }));
  log(whileValid.data.tax === 0, 'it was exempt then');
  const why = (whileValid.data.lines[0].applied || []).find((a) => a.exempt);
  log(why && /Diplomatic/.test(why.exemptReason || '') && why.certificateRef === 'DX-2026-44',
    'and the reason and the certificate travel with the figure');

  log(true, '--- the filing calendar ---');

  const cal = await expect('when returns fall due', call('GET', '/adv-finance/tax/calendar', A));
  const srb = (cal.data.due || []).find((d) => d.regime === 'SRB-SST');
  log(!!srb && /^\d{4}-\d{2}-18$/.test(srb.dueOn), 'each regime is listed on the day of the month it is due');
  log(srb && /previous month/.test(srb.covers), 'and what period it covers');

  log(true, '--- currency, and the difference conversion makes ---');

  await expect('the books are kept in rupees', call('PUT', '/adv-finance/currencies', A, { code: 'PKR', name: 'Pakistan Rupee', isBase: true }));
  await expect('and dollars are accepted', call('PUT', '/adv-finance/currencies', A, { code: 'USD', name: 'US Dollar' }));
  const badCode = await call('PUT', '/adv-finance/currencies', A, { code: 'DOLLARS' });
  log(badCode.status === 400, 'a code that is not three letters is refused');
  const baseRate = await call('POST', '/adv-finance/rates', A, { code: 'PKR', onDate: today, rate: 1 });
  log(baseRate.status === 400, 'and the base currency cannot be given a rate, because it is always one');

  await expect('a rate for September', call('POST', '/adv-finance/rates', A, { code: 'USD', onDate: '2026-09-01', rate: 280, source: 'bank', sourceNote: 'Meezan TT rate' }));
  await expect('and one for March', call('POST', '/adv-finance/rates', A, { code: 'USD', onDate: '2027-03-01', rate: 290 }));

  const conv = await expect('converting a hundred dollars in September',
    call('GET', '/adv-finance/convert?amount=100&code=USD&on=2026-09-01', A));
  log(conv.data.amount === 28000 && conv.data.exact === true, 'uses that day’s rate');

  const between = await expect('and in January, when no rate was filed',
    call('GET', '/adv-finance/convert?amount=100&code=USD&on=2027-01-15', A));
  log(between.data.rate === 280 && between.data.rateDate === '2026-09-01',
    'falls back to the most recent rate before that day, never a later one');
  log(/most recent before/i.test(between.data.note || ''), 'and says which day it used');

  const nothing = await call('GET', '/adv-finance/convert?amount=100&code=USD&on=2020-01-01', A);
  log(nothing.status === 400 && /No rate has been filed/i.test(nothing.data.message || ''),
    'and a day before any filed rate is refused rather than guessed forward');

  const dup = await call('POST', '/adv-finance/rates', A, { code: 'USD', onDate: '2026-09-01', rate: 281 });
  log(dup.status === 409 && dup.data.code === 'NEEDS_REASON',
    'refiling a rate for a day already filed asks why, because last month’s figures have to stay reproducible');
  const corrected = await expect('with a reason, the correction is filed as a new row',
    call('POST', '/adv-finance/rates', A, { code: 'USD', onDate: '2026-09-01', rate: 281, correctionReason: 'The bank sent the wrong sheet.' }));
  log(sid(corrected.data.supersedes), 'pointing at the one it replaces');
  const stillThere = await AcRate.countDocuments({ schoolId: school._id, code: 'USD', onDate: '2026-09-01' });
  log(stillThere === 2, 'and the original is kept, not overwritten');
  const now281 = await call('GET', '/adv-finance/convert?amount=100&code=USD&on=2026-09-01', A);
  log(now281.data.rate === 281, 'while the corrected rate is the one now used');

  log(true, '--- realised and unrealised, kept apart ---');

  const real = await expect('a dollar invoice billed in September and paid in March',
    call('POST', '/adv-finance/realised', A, { amount: 100, code: 'USD', billedOn: '2026-09-01', settledOn: '2027-03-01' }));
  log(real.data.difference === 900 && real.data.direction === 'gain', 'produced a real gain of 900 rupees');
  log(real.data.kind === 'realised', 'and is marked as realised, because money actually moved');

  const unreal = await expect('the revaluation of what is still outstanding', call('GET', '/adv-finance/revaluation', A));
  log(unreal.data.kind === 'unrealised', 'is marked unrealised');
  log(/Nothing has moved/i.test(unreal.data.note || '') && /counted twice/i.test(unreal.data.note || ''),
    'and says in words that nothing has moved and why it is reversed on settlement');

  log(true, '--- who may release the school’s money ---');

  const noCeiling = await call('POST', '/adv-finance/authorisation', A, { kind: 'supplier-bill', role: 'admin', minAmount: 0 });
  log(noCeiling.status === 400 && /unlimited mandate/i.test(noCeiling.data.message || ''),
    'a band with no ceiling is refused unless somebody says they meant an unlimited mandate');

  await expect('the office handles small bills', call('POST', '/adv-finance/authorisation', A,
    { kind: 'supplier-bill', role: 'admin', minAmount: 0, maxAmount: 50000, approversNeeded: 1 }));
  await expect('and two people are needed above that', call('POST', '/adv-finance/authorisation', A,
    { kind: 'supplier-bill', role: 'admin', minAmount: 50000.01, maxAmount: 0, unlimited: true, approversNeeded: 2 }));

  const small = await expect('a small bill', call('GET', '/adv-finance/authorisation/check?kind=supplier-bill&amount=20000', A));
  log(small.data.may === true && small.data.needed === 1, 'one signature is enough');
  const big = await expect('a large one', call('GET', '/adv-finance/authorisation/check?kind=supplier-bill&amount=400000', A));
  log(big.data.may === true && big.data.needed === 2 && big.data.complete === false,
    'needs two, and says how many more after this one');
  log(/more/i.test(big.data.why || ''), 'in words');

  const selfApprove = await expect('the person who prepared it',
    call('GET', `/adv-finance/authorisation/check?kind=supplier-bill&amount=20000&preparedById=${sid(tokens.adminId || '')}`, A));
  log(selfApprove.status === 200, 'is checked against the matrix too');

  const audit = await expect('the matrix is audited', call('GET', '/adv-finance/authorisation', A));
  log(Array.isArray(audit.data.rules) && audit.data.rules.length >= 2, 'the bands are listed');
  const payrollGap = (audit.data.problems || []).find((p) => p.kind !== 'supplier-bill');
  log((audit.data.problems || []).every((p) => p.why), 'and any gap or missing ceiling is reported with what it means');

  log(true, '--- a refund comes from the published table, or not at all ---');

  const noTable = await call('POST', '/adv-finance/he/refund-quote', A, {
    term: 'Spring 2027', withdrawnOn: today, charges: [{ title: 'Tuition', category: 'tuition', amount: 100000 }],
  });
  log(noTable.status === 409 && noTable.data.code === 'NO_PUBLISHED_TABLE',
    'with no published table, no figure is produced');
  log(/treated differently/i.test(noTable.data.message || ''),
    'and the reason given is the one that matters: two students leaving in the same week must be treated the same');

  const table = await expect('a refund table is drafted', call('POST', '/adv-finance/he/calendars', A, {
    term: 'Spring 2027', termStartsOn: dayAdd(-20), termEndsOn: dayAdd(80),
    bands: [
      { byDate: dayAdd(-21), refundPercent: 100, label: 'Before teaching starts' },
      { byDate: dayAdd(-7), refundPercent: 50, label: 'In the first two weeks' },
      { byDate: dayAdd(7), refundPercent: 25, label: 'In the first month' },
    ],
    nonRefundable: [{ category: 'admission', note: 'Never refunded' }],
  }));
  const emptyTable = await expect('an empty one', call('POST', '/adv-finance/he/calendars', A, { term: 'Empty 2027', termStartsOn: dayAdd(10) }));
  const pubEmpty = await call('POST', `/adv-finance/he/calendars/${emptyTable.data._id}/publish`, A);
  log(pubEmpty.status === 400, 'a table with no bands cannot be published');

  const pub = await expect('the table is published', call('POST', `/adv-finance/he/calendars/${table.data._id}/publish`, A));
  log(pub.data.calendar.state === 'Published', 'it is published');
  log(/open to challenge/i.test(pub.data.note || ''),
    'and publishing it after teaching started is called out, because that is what students challenge');

  const frozen = await call('PATCH', `/adv-finance/he/calendars/${table.data._id}`, A, { bands: [{ byDate: today, refundPercent: 90 }] });
  log(frozen.status === 403 && /frozen/i.test(frozen.data.message || ''),
    'a published table cannot be edited mid-term');

  const quote = await expect('a student who left ten days ago', call('POST', '/adv-finance/he/refund-quote', A, {
    term: 'Spring 2027', withdrawnOn: dayAdd(-10),
    charges: [{ title: 'Tuition', category: 'tuition', amount: 100000 }, { title: 'Admission fee', category: 'admission', amount: 20000 }],
  }));
  log(quote.data.percent === 50, 'falls in the 50% band');
  const tui = quote.data.lines.find((l) => l.category === 'tuition');
  const adm = quote.data.lines.find((l) => l.category === 'admission');
  log(tui.refund === 50000, 'half the tuition comes back');
  log(adm.refund === 0 && /not refundable/i.test(adm.reason || ''), 'the admission fee does not, and says so');
  log(quote.data.table.publishedOn === today, 'and the answer names the table it came from');

  const late = await expect('and one who left after the last band', call('POST', '/adv-finance/he/refund-quote', A, {
    term: 'Spring 2027', withdrawnOn: dayAdd(40), charges: [{ title: 'Tuition', category: 'tuition', amount: 100000 }],
  }));
  log(late.data.refund === 0 && /has passed/i.test(late.data.note || ''), 'gets nothing, with the reason');

  log(true, '--- a sponsor’s share is not the family’s debt ---');

  const sponsor = await expect('an employer agrees to sponsor', call('POST', '/adv-finance/he/sponsors', A, {
    name: 'Habib Industries', kind: 'employer', payDays: 45, poRequired: true,
  }));
  const noPo = await call('POST', '/adv-finance/he/awards', A, { sponsorId: sponsor.data._id, studentId: kid._id, percent: 60 });
  log(noPo.status === 400 && /purchase order/i.test(noPo.data.message || ''),
    'a sponsor that requires a purchase order is not billed without one');

  const both = await call('POST', '/adv-finance/he/awards', A, {
    sponsorId: sponsor.data._id, studentId: kid._id, percent: 60, amountPerTerm: 5000, poNumber: 'PO-1',
  });
  log(both.status === 400 && /not both/i.test(both.data.message || ''),
    'a share and a fixed amount together is refused, because which applies would be a guess on a family’s bill');

  const award = await expect('the award is recorded', call('POST', '/adv-finance/he/awards', A, {
    sponsorId: sponsor.data._id, studentId: kid._id, percent: 60, poNumber: 'PO-7781',
    coversCategories: ['tuition'], conditionNote: 'Lapses if attendance falls below 80%.',
  }));
  log(award.data.percent === 60, 'at sixty per cent of tuition');

  const split = await expect('the term’s charges are split', call('POST', `/adv-finance/he/split/${kid._id}`, A, {
    term: 'Spring 2027',
    charges: [{ title: 'Tuition', category: 'tuition', amount: 100000 }, { title: 'Hostel', category: 'hostel', amount: 40000 }],
  }));
  log(split.data.sponsored === 60000, 'the sponsor covers sixty per cent of the tuition');
  log(split.data.family === 80000, 'and the family owes the rest plus the hostel, which the award does not cover');
  const tuiLine = split.data.lines.find((l) => l.category === 'tuition');
  log(tuiLine.shares[0].payDays === 45, 'with the sponsor’s payment terms, because their 45 days is the school’s cash-flow problem');

  await expect('the sponsor stops paying', call('PATCH', `/adv-finance/he/awards/${award.data._id}`, A,
    { state: 'Suspended', stateReason: 'Three invoices unpaid since January.' }));
  const noReasonState = await call('PATCH', `/adv-finance/he/awards/${award.data._id}`, A, { state: 'Ended' });
  log(noReasonState.status === 400, 'and changing an award’s state without a reason is refused: it is money somebody expects');

  const split2 = await expect('the split is asked again', call('POST', `/adv-finance/he/split/${kid._id}`, A,
    { term: 'Spring 2027', charges: [{ title: 'Tuition', category: 'tuition', amount: 100000 }] }));
  log((split2.data.suspended || []).length === 1,
    'the suspended award is reported separately, because the school is carrying that risk and has nowhere else to see it');

  const clear = await expect('graduation clearance', call('GET', `/adv-finance/he/clearance/${kid._id}`, A));
  log(typeof clear.data.owedByStudent === 'number' && typeof clear.data.owedBySponsor === 'number',
    'what the student owes and what a sponsor owes are reported apart');
  log(clear.data.owedBySponsor === 0 || /decision for the school/i.test(clear.data.note || ''),
    'and where a sponsor owes something, the note says the decision is the school’s rather than being made here');
};
