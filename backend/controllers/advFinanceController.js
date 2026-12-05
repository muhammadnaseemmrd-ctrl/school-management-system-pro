// Tax, currency, authorisation limits and higher-education fee questions (M08).
//
// What this does not do is as important as what it does. It does not file a return with any
// revenue authority, does not talk to FBR, and does not post a revaluation as income. It computes
// figures, shows its working, and hands them to the person who is accountable for filing them —
// because a system that files on a school's behalf without a contract and a credential is a system
// that will file something wrong in the school's name.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const AcCurrency = require('../models/AcCurrency');
const AcRate = require('../models/AcRate');
const AcTaxRegime = require('../models/AcTaxRegime');
const AcTaxExemption = require('../models/AcTaxExemption');
const AcWithholding = require('../models/AcWithholding');
const AcAuthMatrix = require('../models/AcAuthMatrix');
const HeFinanceCalendar = require('../models/HeFinanceCalendar');
const HeSponsor = require('../models/HeSponsor');
const HeSponsorAward = require('../models/HeSponsorAward');
const Invoice = require('../models/FeeInvoice');
const Student = require('../models/Student');
const T = require('../utils/advfinance/tax');
const FX = require('../utils/advfinance/fx');
const HE = require('../utils/advfinance/heFinance');
const AUTH = require('../utils/advfinance/authorise');
const SD = require('../utils/schoolDay');

const bad = (res, code, message, extra) => res.status(code).json({ message, ...(extra || {}) });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

exports.meta = async (req, res) => {
  try {
    res.json({
      taxKinds: ['sales', 'withholding', 'income', 'other'],
      levels: ['federal', 'provincial', 'local'],
      authKinds: ['supplier-bill', 'payroll', 'refund', 'petty-cash', 'transfer', 'any'],
      sponsorKinds: ['employer', 'government', 'trust', 'scholarship', 'family-other', 'other'],
      notes: {
        filing: 'Nothing here is filed with any authority. It produces figures for somebody who does.',
        revaluation: 'An unrealised difference is reported, never posted as income. Nothing has moved.',
        refunds: 'A refund is read from the table the school published before the term. Without one, no figure is produced.',
      },
    });
  } catch (e) { sendFailure(res, e); }
};

// ── currencies and rates ────────────────────────────────────────────────────

exports.currencies = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json({ base: await FX.baseOf(schoolId), currencies: await AcCurrency.find({ schoolId }) });
  } catch (e) { sendFailure(res, e); }
};

exports.saveCurrency = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const code = clean(b.code, 6).toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return bad(res, 400, 'A currency code is three letters, like PKR or USD.');
    let c = await AcCurrency.findOne({ schoolId, code });
    if (!c) c = new AcCurrency({ schoolId, code });
    if (b.name !== undefined) c.name = clean(b.name, 80);
    if (b.symbol !== undefined) c.symbol = clean(b.symbol, 8);
    if (b.decimals !== undefined) c.decimals = Math.max(0, Math.min(4, num(b.decimals)));
    if (b.active !== undefined) c.active = !!b.active;
    if (b.note !== undefined) c.note = clean(b.note, 1000);

    if (b.isBase === true) {
      // Exactly one base, and changing it is not a casual edit: every stored figure in the books
      // is expressed in the old one, so this refuses rather than silently reinterpreting history.
      const existing = await AcCurrency.findOne({ schoolId, isBase: true });
      if (existing && sid(existing._id) !== sid(c._id)) {
        const posted = await AcRate.countDocuments({ schoolId });
        if (posted) {
          return bad(res, 409, `The books are kept in ${existing.code} and there are rates filed against it. Changing the base currency would reinterpret every figure already recorded, so it is not done here.`);
        }
        existing.isBase = false;
        await existing.save();
      }
      c.isBase = true;
    }
    await c.save();
    res.json(c);
  } catch (e) { sendFailure(res, e); }
};

exports.rates = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.code) q.code = clean(req.query.code, 6).toUpperCase();
    const list = await AcRate.find(q);
    res.json(list.sort((a, b) => String(b.onDate).localeCompare(String(a.onDate))).slice(0, 400));
  } catch (e) { sendFailure(res, e); }
};

exports.saveRate = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const b = req.body || {};
    const code = clean(b.code, 6).toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return bad(res, 400, 'Which currency?');
    if (!isDay(b.onDate)) return bad(res, 400, 'Which day does this rate apply to?');
    const rate = num(b.rate);
    if (rate <= 0) return bad(res, 400, 'A rate is a positive number.');
    const base = await FX.baseOf(schoolId);
    if (code === base) return bad(res, 400, `${base} is the currency the books are kept in, so it is always one.`);

    // A rate is never edited. A correction is a new row that supersedes the old one, so both stay
    // visible and last month's figures can still be reproduced.
    const prior = (await AcRate.find({ schoolId, code, onDate: b.onDate }))
      .sort((a, c) => new Date(c.createdAt) - new Date(a.createdAt))[0];
    if (prior && !clean(b.correctionReason)) {
      return bad(res, 409, `A rate for ${code} on ${b.onDate} is already filed (${prior.rate}). Say why it is being corrected — the old one is kept either way.`, { code: 'NEEDS_REASON', existing: prior.rate });
    }
    const row = await AcRate.create({
      schoolId, code, onDate: b.onDate, rate,
      source: ['manual', 'bank', 'import'].includes(b.source) ? b.source : 'manual',
      sourceNote: clean(b.sourceNote, 200),
      supersedes: prior ? prior._id : null,
      correctionReason: clean(b.correctionReason, 500),
      enteredById: userId, enteredByName: req.actorName || '',
    });
    res.status(201).json(row);
  } catch (e) { sendFailure(res, e); }
};

exports.convert = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const onKey = isDay(req.query.on) ? req.query.on : await SD.today(schoolId);
    const r = await FX.toBase(schoolId, num(req.query.amount), clean(req.query.code, 6), onKey);
    if (!r.ok) return bad(res, 400, r.why);
    res.json(r);
  } catch (e) { sendFailure(res, e); }
};

// What a settlement actually gained or lost, and what outstanding balances would be worth today.
exports.revaluation = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const onKey = isDay(req.query.on) ? req.query.on : await SD.today(schoolId);
    // Outstanding foreign-currency invoices. A school with none gets an empty, honest answer.
    const base = await FX.baseOf(schoolId);
    const open = (await Invoice.find({ schoolId, status: { $in: ['Open', 'PartiallyPaid'] } }))
      .filter((i) => i.currency && String(i.currency).toUpperCase() !== base);
    const balances = open.map((i) => ({
      ref: i.number, code: i.currency, amount: (i.total || 0) - (i.paid || 0),
      billedOn: i.issueDate ? new Date(i.issueDate).toISOString().slice(0, 10) : onKey,
    }));
    res.json(await FX.unrealised(schoolId, balances, onKey));
  } catch (e) { sendFailure(res, e); }
};

exports.realised = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    if (!isDay(b.billedOn) || !isDay(b.settledOn)) return bad(res, 400, 'Both dates are needed.');
    const r = await FX.realised(schoolId, { amount: num(b.amount), code: clean(b.code, 6), billedOn: b.billedOn, settledOn: b.settledOn });
    if (!r.ok) return bad(res, 400, r.why);
    res.json(r);
  } catch (e) { sendFailure(res, e); }
};

// ── tax ─────────────────────────────────────────────────────────────────────

exports.regimes = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await AcTaxRegime.find({ schoolId }));
  } catch (e) { sendFailure(res, e); }
};

exports.saveRegime = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && (!clean(b.code) || !clean(b.title))) return bad(res, 400, 'A regime needs a code and a title.');
    const r = id ? await AcTaxRegime.findById(id) : new AcTaxRegime({ schoolId, code: clean(b.code, 40), addedByName: req.actorName || '' });
    if (id && (!r || sid(r.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such regime.');
    for (const f of ['title', 'authority', 'province', 'registrationNo']) if (b[f] !== undefined) r[f] = clean(b[f], 200);
    if (b.note !== undefined) r.note = clean(b.note, 2000);
    if (b.kind !== undefined && ['sales', 'withholding', 'income', 'other'].includes(b.kind)) r.kind = b.kind;
    if (b.level !== undefined && ['federal', 'provincial', 'local'].includes(b.level)) r.level = b.level;
    if (b.inclusive !== undefined) r.inclusive = !!b.inclusive;
    if (Array.isArray(b.appliesTo)) r.appliesTo = b.appliesTo.map((x) => clean(x, 40)).filter(Boolean).slice(0, 20);
    if (b.filing !== undefined) {
      r.filing = {
        every: ['month', 'quarter', 'year'].includes(b.filing?.every) ? b.filing.every : 'month',
        dueDayOfMonth: Math.max(1, Math.min(28, num(b.filing?.dueDayOfMonth) || 15)),
        note: clean(b.filing?.note, 500),
      };
    }
    if (Array.isArray(b.rates)) {
      const bands = b.rates.slice(0, 20).map((x) => ({
        percent: num(x?.percent),
        effectiveFrom: isDay(x?.effectiveFrom) ? x.effectiveFrom : '',
        effectiveTo: isDay(x?.effectiveTo) ? x.effectiveTo : '',
        note: clean(x?.note, 300),
      }));
      // Two rates covering the same day would make the tax on a document depend on which row was
      // read first, so overlapping bands are refused rather than resolved arbitrarily.
      const dated = bands.filter((x) => x.effectiveFrom).sort((a, c) => a.effectiveFrom.localeCompare(c.effectiveFrom));
      for (let i = 0; i + 1 < dated.length; i += 1) {
        if (!dated[i].effectiveTo || dated[i].effectiveTo >= dated[i + 1].effectiveFrom) {
          return bad(res, 400, `The ${dated[i].percent}% band has no end date before the ${dated[i + 1].percent}% band starts on ${dated[i + 1].effectiveFrom}. Two rates covering one day would make the tax depend on which row was read first.`);
        }
      }
      r.rates = bands;
    }
    if (b.state !== undefined && ['Active', 'Ended'].includes(b.state)) r.state = b.state;
    await r.save();
    res.status(id ? 200 : 201).json(r);
  } catch (e) { sendFailure(res, e); }
};

exports.exemptions = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await AcTaxExemption.find({ schoolId }));
  } catch (e) { sendFailure(res, e); }
};

exports.saveExemption = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const b = req.body || {};
    if (!b.regimeId) return bad(res, 400, 'Which regime does this exempt from?');
    const regime = await AcTaxRegime.findById(b.regimeId);
    if (!regime || sid(regime.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such regime.');
    if (!clean(b.reason)) return bad(res, 400, 'Say why this is exempt. It is the first thing an audit asks.');
    const scope = ['category', 'student', 'payer'].includes(b.scope) ? b.scope : 'category';
    if (scope === 'category' && !clean(b.category)) return bad(res, 400, 'Which category of charge?');
    if (scope === 'student' && !b.studentId) return bad(res, 400, 'Which learner?');
    const row = await AcTaxExemption.create({
      schoolId, regimeId: regime._id, scope,
      category: clean(b.category, 40), studentId: b.studentId || null, payerName: clean(b.payerName, 200),
      reason: clean(b.reason, 500),
      certificateRef: clean(b.certificateRef, 120),
      evidenceFileId: b.evidenceFileId || null,
      effectiveFrom: isDay(b.effectiveFrom) ? b.effectiveFrom : '',
      effectiveTo: isDay(b.effectiveTo) ? b.effectiveTo : '',
      approvedById: userId, approvedByName: req.actorName || '',
    });
    res.status(201).json({
      exemption: row,
      note: row.effectiveTo ? '' : 'This has no end date, so it will keep exempting charges until somebody revokes it. A certificate usually has an expiry — record it.',
    });
  } catch (e) { sendFailure(res, e); }
};

// What the tax on a set of charges would be, at the rates in force on a given day.
exports.quote = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const onKey = isDay(b.on) ? b.on : await SD.today(schoolId);
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 100).map((l) => ({
      title: clean(l?.title, 200), category: clean(l?.category, 40), amount: num(l?.amount),
    }));
    if (!lines.length) return bad(res, 400, 'What is being charged?');
    res.json(await T.taxFor(schoolId, { lines, onKey, studentId: b.studentId || null }));
  } catch (e) { sendFailure(res, e); }
};

exports.calendar = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json({ due: await T.calendar(schoolId, await SD.today(schoolId), { months: Math.min(24, num(req.query.months) || 6) }) });
  } catch (e) { sendFailure(res, e); }
};

// ── withholding certificates ────────────────────────────────────────────────

exports.withholdings = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.state) q.state = clean(req.query.state, 20);
    const list = await AcWithholding.find(q);
    const today = await SD.today(schoolId);
    res.json({
      certificates: list.sort((a, b) => String(b.onDate).localeCompare(String(a.onDate))).slice(0, 300),
      // Tax withheld and not yet paid over is the school's debt, and the payee cannot claim the
      // credit until the certificate reaches them. Both are overdue things, so both are surfaced.
      notDeposited: list.filter((c) => c.state === 'Issued' && !c.depositedOn)
        .map((c) => ({ _id: c._id, serial: c.serial, payeeName: c.payeeName, withheldAmount: c.withheldAmount, onDate: c.onDate })),
      notGiven: list.filter((c) => c.state !== 'Void' && !c.issuedOn)
        .map((c) => ({ _id: c._id, serial: c.serial, payeeName: c.payeeName })),
      today,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.saveWithholding = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const today = await SD.today(schoolId);
    if (!clean(b.payeeName)) return bad(res, 400, 'Who was paid?');
    const gross = num(b.grossAmount);
    const percent = num(b.percent);
    if (gross <= 0) return bad(res, 400, 'What was the gross amount?');
    if (percent <= 0 || percent >= 100) return bad(res, 400, 'The rate is a percentage between 0 and 100.');
    const withheld = T.round2(gross * (percent / 100));

    const year = (isDay(b.onDate) ? b.onDate : today).slice(0, 4);
    const n = await AcWithholding.countDocuments({ schoolId });
    const row = await AcWithholding.create({
      schoolId,
      regimeId: b.regimeId || null,
      serial: `WHT-${year}-${String(n + 1).padStart(5, '0')}`,
      payeeName: clean(b.payeeName, 200),
      payeeNtn: clean(b.payeeNtn, 40),
      payeeKind: ['supplier', 'staff', 'contractor', 'landlord', 'other'].includes(b.payeeKind) ? b.payeeKind : 'supplier',
      supplierId: b.supplierId || null,
      onDate: isDay(b.onDate) ? b.onDate : today,
      grossAmount: gross, percent, withheldAmount: withheld, netPaid: T.round2(gross - withheld),
      section: clean(b.section, 40),
      currency: clean(b.currency, 6).toUpperCase() || 'PKR',
      note: clean(b.note, 2000),
    });
    res.status(201).json({
      certificate: row,
      // Said once, because this is the part schools forget and the payee pays for.
      note: 'The payee cannot claim this credit until the certificate reaches them, and the amount withheld is the school’s debt until it is paid over. Both are tracked on the list.',
    });
  } catch (e) { sendFailure(res, e); }
};

exports.markWithholding = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const row = await AcWithholding.findById(req.params.id);
    if (!row || sid(row.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such certificate.');
    const b = req.body || {};
    const today = await SD.today(schoolId);
    if (b.issued) { row.issuedOn = isDay(b.issuedOn) ? b.issuedOn : today; row.issuedByName = req.actorName || ''; if (row.state === 'Draft') row.state = 'Issued'; }
    if (b.deposited) {
      if (!clean(b.depositRef)) return bad(res, 400, 'What is the deposit reference? Without it the payment cannot be traced.');
      row.depositedOn = isDay(b.depositedOn) ? b.depositedOn : today;
      row.depositRef = clean(b.depositRef, 120);
      row.state = 'Deposited';
    }
    if (b.voidReason) {
      if (row.state === 'Deposited') return bad(res, 400, 'This has been paid over to the authority, so it cannot be voided here.');
      row.state = 'Void';
      row.voidReason = clean(b.voidReason, 500);
    }
    await row.save();
    res.json(row);
  } catch (e) { sendFailure(res, e); }
};

// ── who may authorise what ──────────────────────────────────────────────────

exports.matrix = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json({ rules: await AUTH.describe(schoolId), ...(await AUTH.audit(schoolId)) });
  } catch (e) { sendFailure(res, e); }
};

exports.saveRule = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    const r = id ? await AcAuthMatrix.findById(id) : new AcAuthMatrix({ schoolId, setByName: req.actorName || '' });
    if (id && (!r || sid(r.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such rule.');
    if (b.kind !== undefined && ['supplier-bill', 'payroll', 'refund', 'petty-cash', 'transfer', 'any'].includes(b.kind)) r.kind = b.kind;
    if (b.role !== undefined && ['admin', 'principal', 'accountant', 'director'].includes(b.role)) r.role = b.role;
    if (b.userId !== undefined) r.userId = b.userId || null;
    if (b.userName !== undefined) r.userName = clean(b.userName, 120);
    if (b.minAmount !== undefined) r.minAmount = Math.max(0, num(b.minAmount));
    if (b.maxAmount !== undefined) r.maxAmount = Math.max(0, num(b.maxAmount));
    if (b.approversNeeded !== undefined) r.approversNeeded = Math.max(1, Math.min(5, num(b.approversNeeded)));
    if (b.active !== undefined) r.active = !!b.active;
    if (b.note !== undefined) r.note = clean(b.note, 1000);
    if (r.maxAmount && r.minAmount > r.maxAmount) return bad(res, 400, 'The band starts above where it ends.');
    // An unlimited mandate has to be asked for, not arrived at by leaving a field blank.
    if (!r.maxAmount && b.unlimited !== true) {
      return bad(res, 400, 'This band has no ceiling, which is an unlimited mandate. Set a maximum, or send unlimited: true to say you meant it.');
    }
    await r.save();
    res.status(id ? 200 : 201).json(r);
  } catch (e) { sendFailure(res, e); }
};

exports.mayApprove = async (req, res) => {
  try {
    const { schoolId, role, userId } = req.user;
    const r = await AUTH.check(schoolId, {
      kind: clean(req.query.kind, 20) || 'any',
      amount: num(req.query.amount),
      role,
      userId,
      preparedById: req.query.preparedById || null,
      approvedBy: String(req.query.approvedBy || '').split(',').filter(Boolean),
    });
    res.json(r);
  } catch (e) { sendFailure(res, e); }
};

// ── higher-education fees ───────────────────────────────────────────────────

exports.calendars = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await HeFinanceCalendar.find({ schoolId }));
  } catch (e) { sendFailure(res, e); }
};

exports.saveCalendar = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && (!clean(b.term) || !isDay(b.termStartsOn))) return bad(res, 400, 'A refund table needs a term and the day teaching starts.');
    const c = id ? await HeFinanceCalendar.findById(id) : new HeFinanceCalendar({ schoolId, term: clean(b.term, 60), termStartsOn: b.termStartsOn });
    if (id && (!c || sid(c.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such table.');
    // Published and then frozen: a refund table edited mid-term is what students take to a
    // regulator, and rightly.
    if (c.state === 'Published' && b.state !== 'Superseded') {
      return bad(res, 403, 'This table is published, so it is frozen. Publish a new version to change the bands.');
    }
    if (b.title !== undefined) c.title = clean(b.title, 200);
    if (b.termEndsOn !== undefined) c.termEndsOn = isDay(b.termEndsOn) ? b.termEndsOn : '';
    if (b.note !== undefined) c.note = clean(b.note, 2000);
    if (Array.isArray(b.bands)) {
      c.bands = b.bands.slice(0, 12).map((x) => ({
        byDate: isDay(x?.byDate) ? x.byDate : '',
        refundPercent: Math.max(0, Math.min(100, num(x?.refundPercent))),
        label: clean(x?.label, 120),
      })).filter((x) => x.byDate);
    }
    if (Array.isArray(b.nonRefundable)) {
      c.nonRefundable = b.nonRefundable.slice(0, 12).map((x) => ({ category: clean(x?.category, 40), note: clean(x?.note, 300) })).filter((x) => x.category);
    }
    await c.save();
    res.status(id ? 200 : 201).json(c);
  } catch (e) { sendFailure(res, e); }
};

exports.publishCalendar = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const c = await HeFinanceCalendar.findById(req.params.id);
    if (!c || sid(c.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such table.');
    if (c.state !== 'Draft') return bad(res, 400, 'Only a draft can be published.');
    if (!(c.bands || []).length) return bad(res, 400, 'A table with no bands in it refunds nothing, which is probably not what was meant.');
    const today = await SD.today(schoolId);
    // Published after teaching starts is the thing students complain about, and they are right to.
    const late = c.termStartsOn && today > c.termStartsOn;
    c.state = 'Published';
    c.publishedOn = today;
    c.publishedByName = req.actorName || '';
    await c.save();
    res.json({
      calendar: c,
      note: late ? `Teaching started on ${c.termStartsOn} and this was published on ${today}. A refund table published after the term begins is open to challenge; publish next term's before it starts.` : '',
    });
  } catch (e) { sendFailure(res, e); }
};

exports.refundQuote = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    if (!clean(b.term)) return bad(res, 400, 'Which term?');
    if (!isDay(b.withdrawnOn)) return bad(res, 400, 'What day did they withdraw?');
    const charges = (Array.isArray(b.charges) ? b.charges : []).slice(0, 60).map((c) => ({
      title: clean(c?.title, 200), category: clean(c?.category, 40), amount: num(c?.amount),
    }));
    const r = await HE.refundFor(schoolId, { term: clean(b.term, 60), withdrawnOn: b.withdrawnOn, charges });
    if (!r.ok) return bad(res, 409, r.why, { code: 'NO_PUBLISHED_TABLE' });
    res.json(r);
  } catch (e) { sendFailure(res, e); }
};

exports.sponsors = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await HeSponsor.find({ schoolId }));
  } catch (e) { sendFailure(res, e); }
};

exports.saveSponsor = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id && !clean(b.name)) return bad(res, 400, 'A sponsor needs a name.');
    const s = id ? await HeSponsor.findById(id) : new HeSponsor({ schoolId, name: clean(b.name, 200) });
    if (id && (!s || sid(s.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such sponsor.');
    for (const f of ['name', 'contactName', 'email', 'phone', 'ntn']) if (b[f] !== undefined) s[f] = clean(b[f], 200);
    for (const f of ['address', 'note']) if (b[f] !== undefined) s[f] = clean(b[f], 2000);
    if (b.kind !== undefined) s.kind = ['employer', 'government', 'trust', 'scholarship', 'family-other', 'other'].includes(b.kind) ? b.kind : 'other';
    if (b.payDays !== undefined) s.payDays = Math.max(0, Math.min(365, num(b.payDays)));
    if (b.invoiceTo !== undefined && ['sponsor', 'student'].includes(b.invoiceTo)) s.invoiceTo = b.invoiceTo;
    if (b.poRequired !== undefined) s.poRequired = !!b.poRequired;
    if (b.state !== undefined && ['Active', 'Suspended', 'Ended'].includes(b.state)) s.state = b.state;
    await s.save();
    res.status(id ? 200 : 201).json(s);
  } catch (e) { sendFailure(res, e); }
};

exports.awards = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const q = { schoolId };
    if (req.query.studentId) q.studentId = req.query.studentId;
    if (req.query.sponsorId) q.sponsorId = req.query.sponsorId;
    res.json(await HeSponsorAward.find(q));
  } catch (e) { sendFailure(res, e); }
};

exports.saveAward = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const id = req.params.id;
    if (!id) {
      if (!b.sponsorId || !b.studentId) return bad(res, 400, 'Which sponsor, and which learner?');
      const sp = await HeSponsor.findById(b.sponsorId);
      const st = await Student.findById(b.studentId);
      if (!sp || sid(sp.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such sponsor.');
      if (!st || sid(st.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
      if (sp.poRequired && !clean(b.poNumber)) return bad(res, 400, `${sp.name} requires a purchase order number before anything is billed to them.`);
    }
    const a = id ? await HeSponsorAward.findById(id) : new HeSponsorAward({
      schoolId, sponsorId: b.sponsorId, studentId: b.studentId, agreedByName: req.actorName || '',
    });
    if (id && (!a || sid(a.schoolId) !== sid(schoolId))) return bad(res, 404, 'No such award.');
    if (b.percent !== undefined) a.percent = Math.max(0, Math.min(100, num(b.percent)));
    if (b.amountPerTerm !== undefined) a.amountPerTerm = Math.max(0, num(b.amountPerTerm));
    // One or the other. Both set is ambiguous, and the ambiguity lands on a family's bill.
    if (a.percent && a.amountPerTerm) return bad(res, 400, 'A share or a fixed amount, not both — otherwise which one applies is anybody’s guess.');
    if (!a.percent && !a.amountPerTerm) return bad(res, 400, 'How much is being covered — a share of the bill, or a fixed amount each term?');
    for (const f of ['reference', 'poNumber', 'currency', 'fromTerm', 'toTerm']) if (b[f] !== undefined) a[f] = clean(b[f], 60);
    if (b.conditionNote !== undefined) a.conditionNote = clean(b.conditionNote, 4000);
    if (Array.isArray(b.coversCategories)) a.coversCategories = b.coversCategories.map((x) => clean(x, 40)).filter(Boolean).slice(0, 20);
    if (b.termsRemaining !== undefined) a.termsRemaining = Math.max(0, num(b.termsRemaining));
    if (b.state !== undefined && ['Active', 'Suspended', 'Ended'].includes(b.state)) {
      if (b.state !== 'Active' && !clean(b.stateReason)) return bad(res, 400, 'Say why. A suspended award is money somebody is still expecting.');
      a.state = b.state;
      a.stateReason = clean(b.stateReason, 500);
    }
    await a.save();
    res.status(id ? 200 : 201).json(a);
  } catch (e) { sendFailure(res, e); }
};

exports.split = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const b = req.body || {};
    const charges = (Array.isArray(b.charges) ? b.charges : []).slice(0, 60).map((c) => ({
      title: clean(c?.title, 200), category: clean(c?.category, 40), amount: num(c?.amount),
    }));
    res.json(await HE.splitFor(schoolId, req.params.studentId, { term: clean(b.term, 60), charges }));
  } catch (e) { sendFailure(res, e); }
};

exports.clearance = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const student = await Student.findById(req.params.studentId);
    if (!student || sid(student.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such learner.');
    const open = (await Invoice.find({ schoolId, studentId: student._id, status: { $in: ['Open', 'PartiallyPaid'] } }));
    const awards = await HeSponsorAward.find({ schoolId, studentId: student._id, state: { $in: ['Active', 'Suspended'] } });
    const sponsorIds = new Set(awards.map((a) => sid(a.sponsorId)));
    const outstanding = open.map((i) => ({
      ref: i.number, amount: (i.total || 0) - (i.paid || 0),
      // An invoice is a sponsor's only if an award covers that period; otherwise it is the family's.
      sponsorId: sponsorIds.size && awards.some((a) => !a.fromTerm || !i.period || a.fromTerm <= i.period) ? [...sponsorIds][0] : null,
    })).filter((o) => o.amount > 0);
    res.json(await HE.clearance(schoolId, student._id, { outstanding, holds: [] }));
  } catch (e) { sendFailure(res, e); }
};
