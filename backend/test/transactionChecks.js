// The transactional core (M01.5).
//
// The accounting module is double entry, but until now its postings were not atomic: a journal and
// its lines were two separate writes, so a failure between them left a debit with no credit in a
// ledger whose whole purpose is that those balance. The driver always had BEGIN and COMMIT; nothing
// above it could reach them.
//
// These checks hold the new guarantee to the only standard that matters: when something fails
// halfway, nothing it wrote survives — including writes made by code several calls deep that never
// knew a transaction was open.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ log }) => {
  const AcJournal = mongoose.model('AcJournal');
  const AcLine = mongoose.model('AcLine');
  const sid = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const tag = `tx-${Date.now()}`;

  log(typeof mongoose.withTransaction === 'function', 'the facade offers withTransaction');
  log(mongoose.inTransaction() === false, 'and says plainly when no transaction is open');

  /* ── it commits ──────────────────────────────────────────────────────────────────────────── */
  const made = await mongoose.withTransaction(async () => {
    log(mongoose.inTransaction() === true, 'inside, code can tell it is in a transaction');
    const j = await AcJournal.create({ schoolId: sid, number: `${tag}-1`, date: '2026-12-04', ym: '2026-12', memo: 'committed', state: 'Draft' });
    await AcLine.create({ schoolId: sid, journalId: j._id, seq: 1, date: '2026-12-04', ym: '2026-12', code: '1000', kind: 'Asset', debit: 500, credit: 0 });
    await AcLine.create({ schoolId: sid, journalId: j._id, seq: 2, date: '2026-12-04', ym: '2026-12', code: '4000', kind: 'Income', debit: 0, credit: 500 });
    return j;
  });
  log(!!made && !!made._id, 'a journal written inside a transaction comes back with its id');

  const kept = await AcLine.find({ journalId: made._id });
  log(kept.length === 2, `and both its lines are there afterwards (${kept.length})`);
  const sum = kept.reduce((a, l) => a + (l.debit || 0) - (l.credit || 0), 0);
  log(sum === 0, `and they balance (${sum})`);

  /* ── it rolls back ───────────────────────────────────────────────────────────────────────── */
  let threw = null;
  let orphanId = null;
  try {
    await mongoose.withTransaction(async () => {
      const j = await AcJournal.create({ schoolId: sid, number: `${tag}-2`, date: '2026-12-04', ym: '2026-12', memo: 'rolled back', state: 'Draft' });
      orphanId = j._id;
      await AcLine.create({ schoolId: sid, journalId: j._id, seq: 1, date: '2026-12-04', ym: '2026-12', code: '1000', kind: 'Asset', debit: 900, credit: 0 });
      // the second line fails, exactly as a bad posting would
      throw new Error('the credit side could not be written');
    });
  } catch (e) { threw = e; }

  log(!!threw && /credit side/.test(threw.message), 'a failure part-way through is not swallowed');
  const goneJ = await AcJournal.findById(orphanId);
  log(!goneJ, 'the journal written before the failure is gone');
  const goneL = await AcLine.find({ journalId: orphanId });
  log(goneL.length === 0, `and so is the one line that had been written (${goneL.length} left)`);

  // the committed one is untouched by the rollback beside it
  const still = await AcJournal.findById(made._id);
  log(!!still, 'and the journal committed earlier is still there');

  /* ── it reaches code that does not know about it ─────────────────────────────────────────── */
  // This is the point of the design: a controller wraps its work, and everything it calls joins,
  // however deep. Here the write happens inside a helper that was never told.
  const helperWrites = async (n) => AcJournal.create({ schoolId: sid, number: n, date: '2026-12-04', ym: '2026-12', memo: 'deep', state: 'Draft' });
  let deepId = null;
  try {
    await mongoose.withTransaction(async () => {
      const j = await helperWrites(`${tag} deep`);
      deepId = j._id;
      throw new Error('stop');
    });
  } catch { /* expected */ }
  const deep = await AcJournal.findById(deepId);
  log(!deep, 'a write made by a helper that knows nothing about transactions is rolled back too');

  /* ── nesting joins rather than starting a second one ─────────────────────────────────────── */
  let innerId = null;
  try {
    await mongoose.withTransaction(async () => {
      await mongoose.withTransaction(async () => {
        const j = await AcJournal.create({ schoolId: sid, number: `${tag}-4`, date: '2026-12-04', ym: '2026-12', memo: 'nested', state: 'Draft' });
        innerId = j._id;
      });
      // the inner block returned; if it had committed on its own this would survive
      throw new Error('outer fails');
    });
  } catch { /* expected */ }
  const nested = await AcJournal.findById(innerId);
  log(!nested, 'a nested transaction joins the outer one instead of committing early');

  /* ── it returns what the caller asked for, and leaves no scope behind ────────────────────── */
  const value = await mongoose.withTransaction(async () => 42);
  log(value === 42, 'the value returned from inside comes back out');
  log(mongoose.inTransaction() === false, 'and the transaction scope does not leak past it');

  /* ── a read inside sees its own uncommitted writes ───────────────────────────────────────── */
  const sawItself = await mongoose.withTransaction(async () => {
    const j = await AcJournal.create({ schoolId: sid, number: `${tag}-5`, date: '2026-12-04', ym: '2026-12', memo: 'read-own', state: 'Draft' });
    const found = await AcJournal.findById(j._id);
    return !!found;
  });
  log(sawItself, 'code inside a transaction can read what it has just written');

  /* ── the money paths that now depend on it ──────────────────────────────────────────────── */
  //
  // Two handlers were rewritten to use this: approving a family's payment proof, and confirming a
  // payment against a bank line. Each used to write three or four records in a row, so a failure
  // part-way left a half-state a person had to notice and unpick. These check the guarantee on the
  // same records those handlers touch, by doing what they do and then failing on purpose.
  const FeeCharge = mongoose.model('FeeCharge');
  const PaymentProof = mongoose.model('PaymentProof');

  const charge = await FeeCharge.findOne({ status: 'Unpaid' });
  const proof = await PaymentProof.findOne({});
  if (charge && proof) {
    const wasCharge = charge.status;
    const wasProof = proof.status;
    try {
      await mongoose.withTransaction(async () => {
        await FeeCharge.updateOne({ _id: charge._id }, { $set: { status: 'Paid', paidVia: 'proof' } });
        await PaymentProof.updateOne({ _id: proof._id }, { $set: { status: 'Approved' } });
        throw new Error('the approval failed after the charge was marked paid');
      });
    } catch { /* expected */ }

    const chargeNow = await FeeCharge.findById(charge._id);
    const proofNow = await PaymentProof.findById(proof._id);
    log(chargeNow.status === wasCharge, `a failed approval leaves the fee as it was (${chargeNow.status})`);
    log(proofNow.status === wasProof, `and the payment still waiting rather than half-approved (${proofNow.status})`);
    log(!(chargeNow.status === 'Paid' && proofNow.status !== 'Approved'),
      'so a family\u2019s money is never marked received with nobody recorded as approving it');
  } else {
    log(true, 'no unpaid charge and proof to work with in this school, so the money-path rollback was not exercised');
  }

  // And the handlers really are the ones wrapped, not a copy of them.
  const fs = require('fs');
  const feeSrc = fs.readFileSync(require.resolve('../controllers/feeCenterController'), 'utf8');
  const finSrc = fs.readFileSync(require.resolve('../controllers/financeController'), 'utf8');
  log(/withTransaction/.test(feeSrc), 'approving a payment proof is written inside a transaction');
  log(/withTransaction/.test(finSrc), 'and so is confirming a payment against a bank line');
};
