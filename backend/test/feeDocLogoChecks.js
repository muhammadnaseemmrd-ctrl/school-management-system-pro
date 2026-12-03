// The bank's mark and the school's mark on the money a family is asked for.
//
// A challan a parent takes to a bank counter has to look like it came from the school and name the bank it is
// going to. These check that both marks are on it, and that the amount is not lost among the figures.
module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin;
  const School = require('../models/School');
  console.log('\n— Logos on the fee documents —');

  const me = (await call('GET', '/schools/my', A)).data;
  const schoolId = (me.school || me)._id;

  const saved = await expect('a bank logo and branch can be recorded with the bank details', call('PUT', `/schools/${schoolId}`, A, {
    paymentInfo: { bankName: 'Meezan Bank', branch: 'F-8 Markaz, Islamabad', accountTitle: 'Demo Public School', accountNumber: '0123-4567890', iban: 'PK36MEZN0001234567890', bankLogo: 'https://example.test/meezan.png' },
  }));
  const back = await School.findById(schoolId).select('paymentInfo');
  log(back.paymentInfo.bankLogo === 'https://example.test/meezan.png', 'the bank logo is kept');
  log(back.paymentInfo.branch === 'F-8 Markaz, Islamabad', 'and the branch with it');

  const { buildBase } = require('../utils/studio/baseTemplates');
  const bills = buildBase().filter((t) => ['challan', 'invoice', 'receipt'].includes(t.family) && t.paper === 'A4');
  log(bills.length === 3, `the challan, the invoice and an A4 receipt are all offered (${bills.length})`);
  for (const t of bills) {
    const names = t.layout.sides[0].layers.map((l) => l.name);
    const fields = t.layout.sides[0].layers.filter((l) => l.type === 'image').map((l) => l.field);
    log(fields.includes('school.logo'), `${t.key}: carries the school logo`);
    log(fields.includes('invoice.bankLogo'), `${t.key}: carries the bank logo`);
    log(names.includes('Amount value'), `${t.key}: the amount has a box of its own`);
  }
  const challan = buildBase().find((t) => t.key === 'fee-challan').layout.sides[0].layers;
  log(challan.some((l) => l.name === 'Tear line' && l.dash > 0), 'the challan has a dotted tear line for the bank copy');
  log(challan.some((l) => l.name === 'Stub amount'), 'and a stub with the amount on it');

  const { PROVENANCE } = require('../utils/studio/baseTemplates');
  log(!!PROVENANCE, 'the base templates still declare where they came from');
};
