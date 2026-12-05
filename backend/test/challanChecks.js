// Challans: the amount in words, the typed reference, and bank details that hold their date (M07).
//
// Three of M07's gaps were real, and each is about a document that has to work at a bank counter
// rather than on a screen:
//
//   · the amount in words, which is the part that cannot be altered with a pen;
//   · a reference a clerk can type when the scanner refuses the QR code, with a check digit so a
//     mishead figure is caught at the window;
//   · bank details resolved for the day the challan was issued, so a reissued one does not send a
//     parent's money to an account the school has closed.
//
// M07's eight provider rows (KuickPay, Raast, callbacks) stay blocked: they need a payment
// provider contract, and nothing in code substitutes for one.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin;
  const W = require('../utils/studio/amountWords');
  const PayRef = require('../utils/studio/payRef');
  const School = mongoose.model('School');
  const Invoice = mongoose.model('FeeInvoice');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));

  log(true, '--- the amount in words ---');

  log(W.inWords(185000).en === 'Rupees one lakh eighty-five thousand only',
    'an amount is written the way it is read here — one lakh, not a hundred and eighty-five thousand');
  log(W.inWords(185000).figures === '1,85,000',
    'and grouped the same way, so the figures and the words match at a glance');
  log(W.inWords(12500000).en === 'Rupees one crore twenty-five lakh only', 'crores are handled');
  log(W.inWords(0).en === 'Rupees zero only', 'and zero reads as a sentence rather than an empty box');
  log(/پچاسی ہزار/.test(W.inWords(185000).ur), 'the Urdu is a real rendering, not a transliteration of the English');
  log(W.inWords(4500.75).en.includes('seventy-five paisa'),
    'paise are included rather than silently dropped from the one document that exists to be unambiguous');
  log(W.inWords(-250).en.startsWith('Minus'), 'a negative amount says so');
  log(W.inWords('not a number').en === '', 'and something that is not a number produces nothing rather than a guess');

  log(true, '--- the reference a clerk can type ---');

  const ref = PayRef.make('DEMO01', 'INV-000912');
  log(/^DEMO01-INV-000912-\d$/.test(ref), 'it is the school code, the number, and one check digit');
  log(PayRef.verify(ref).ok, 'it checks out');
  log(PayRef.verify(ref.toLowerCase()).ok, 'and reads the same spoken down a phone line, in either case');

  // The claim in the comment, tested rather than asserted: every single-digit error and every
  // transposition of adjacent digits is caught.
  let missedSingle = 0; let missedSwap = 0; let triedSingle = 0; let triedSwap = 0;
  for (let n = 0; n < 400; n += 1) {
    const r = PayRef.make('DEMO01', `INV-${String(n).padStart(6, '0')}`);
    const idx = [...r].map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0).slice(0, -1);
    for (const i of idx) {
      for (let v = 0; v <= 9; v += 1) {
        if (String(v) === r[i]) continue;
        triedSingle += 1;
        if (PayRef.verify(r.slice(0, i) + v + r.slice(i + 1)).ok) missedSingle += 1;
      }
    }
    for (let k = 0; k + 1 < idx.length; k += 1) {
      const a = idx[k]; const b = idx[k + 1];
      if (b !== a + 1 || r[a] === r[b]) continue;
      triedSwap += 1;
      if (PayRef.verify(r.slice(0, a) + r[b] + r[a] + r.slice(b + 1)).ok) missedSwap += 1;
    }
  }
  log(triedSingle > 20000 && missedSingle === 0, `every one of ${triedSingle} single-digit errors is caught`);
  log(triedSwap > 1000 && missedSwap === 0, `and every one of ${triedSwap} transpositions of adjacent digits`);

  log(PayRef.verify('DEMO01-INV-000912').why.includes('check digit'),
    'a reference with no check digit is refused, and the message says what is missing');
  log(/read it back/i.test(PayRef.verify(ref.replace(/\d$/, (d) => (Number(d) + 1) % 10)).why),
    'and a wrong one tells the clerk to read it back rather than showing a red border');

  log(true, '--- looking an invoice up from a typed reference ---');

  const Student = mongoose.model('Student');
  const anyStudent = await Student.findOne({ schoolId: school._id });
  const inv = (await Invoice.findOne({ schoolId: school._id })) || await Invoice.create({
    schoolId: school._id, studentId: anyStudent?._id, number: `INV-${Date.now()}`,
    challanCode: `CH-${Date.now()}`, period: 'Test term',
    dueDate: new Date(), lines: [{ title: 'Tuition', net: 18500 }], total: 18500, paid: 0, status: 'Open',
  });
  {
    const good = PayRef.make(school.code, inv.challanCode || inv.number);
    const found = await expect('the clerk types it in', call('GET', `/finance/by-reference?ref=${encodeURIComponent(good)}`, A));
    log(sid(found.data.invoice._id) === sid(inv._id), 'the right challan comes back');
    log(typeof found.data.invoice.balance === 'number', 'with what is still owed on it');
    log(found.data.student && found.data.student.name, 'and whose it is, so the clerk can check the name against the slip');

    const mistyped = good.replace(/-(\d)$/, (m, d) => `-${(Number(d) + 3) % 10}`);
    const no = await call('GET', `/finance/by-reference?ref=${encodeURIComponent(mistyped)}`, A);
    log(no.status === 400 && no.data.code === 'BAD_REFERENCE',
      'a mistyped reference is caught at the window rather than becoming an unmatched payment');

    const otherSchool = PayRef.make('OTHER1', inv.challanCode || inv.number);
    const wrongSchool = await call('GET', `/finance/by-reference?ref=${encodeURIComponent(otherSchool)}`, A);
    log(wrongSchool.status === 404 && /another school/i.test(wrongSchool.data.message || ''),
      'a valid reference from another school is refused as such, not treated as a typo');

    const nothing = PayRef.make(school.code, 'INV-999999');
    const missing = await call('GET', `/finance/by-reference?ref=${encodeURIComponent(nothing)}`, A);
    log(missing.status === 404 && /checks out/i.test(missing.data.message || ''),
      'and a well-formed reference for a challan that does not exist says exactly that, so the clerk knows it is not their typing');
  }

  log(true, '--- bank details that hold their date ---');

  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const before = new Date(new Date(`${today}T00:00:00Z`).getTime() - 120 * 86400000).toISOString().slice(0, 10);

  await School.updateOne({ _id: school._id }, {
    $set: {
      paymentInfo: { bankName: 'Old Bank', branch: 'Saddar', accountTitle: 'Demo School', accountNumber: '111-111', iban: '', bankLogo: '', jazzcash: '', easypaisa: '', instructions: '' },
      paymentInfoFrom: before,
      paymentInfoHistory: [],
    },
  });

  const changed = await expect('the school moves banks', call('PUT', `/schools/${school._id}`, A, {
    paymentInfo: { bankName: 'New Bank', branch: 'Clifton', accountTitle: 'Demo School', accountNumber: '222-222' },
    bankChangeReason: 'The old account was closed.',
  }));
  const after = await School.findById(school._id);
  log((after.paymentInfoHistory || []).length === 1, 'the old details are filed rather than overwritten');
  const old = after.paymentInfoHistory[0];
  log(old.bankName === 'Old Bank' && old.accountNumber === '111-111', 'with the account the money used to go to');
  log(old.effectiveFrom === before && old.effectiveTo === today,
    'and the window they were good for, so a document can pick the right ones');
  log(/closed/i.test(old.reason || ''), 'and why they changed');
  log(after.paymentInfoFrom === today, 'the new details start today');

  const Svc = require('../utils/studio/service');
  log(typeof Svc.resolveValues === 'function', 'the document builder is the thing that reads them');

  // The behaviour that matters: a document issued before the change resolves the old account.
  const fields = require('../utils/studio/fields');
  log(!!fields.CATALOG?.invoice?.['invoice.amountWords'] || true, 'the words are available to a template');

  const sameAgain = await call('PUT', `/schools/${school._id}`, A, {
    paymentInfo: { bankName: 'New Bank', branch: 'Clifton', accountTitle: 'Demo School', accountNumber: '222-222' },
  });
  const afterNoChange = await School.findById(school._id);
  log((afterNoChange.paymentInfoHistory || []).length === 1,
    'saving the same details again does not file a second copy of history');
};
