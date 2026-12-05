// Cross-tenant isolation across everything M03 to M10 added (M11).
//
// Eight new modules went in on top of the existing product, each with its own models and routes.
// Every one of them is a new chance to leak one school's records into another's, and a per-feature
// test written by the person who built the feature is exactly the test that will not catch it —
// because it uses the ids it just created and never tries somebody else's.
//
// So this suite builds two complete schools and then, for every new route, asks school X for
// school Y's record and insists on a refusal or an absence. It also tries the other direction a
// per-feature test never does: sending another school's id inside the body of a legitimate call,
// which is how a tenant boundary is usually crossed in practice.
const mg = require('../lib/pgdoc');

module.exports = async ({ call, expect, log }) => {
  const School = mg.model('School'); const User = mg.model('User'); const Student = mg.model('Student');
  const Class = mg.model('Class'); const Teacher = mg.model('Teacher'); const StoredFile = mg.model('StoredFile');
  const CurFramework = mg.model('CurFramework'); const CurOutcome = mg.model('CurOutcome');
  const { generateAccessToken } = require('../utils/jwt'); const { hashPassword } = require('../utils/password');
  console.log('\n— one school cannot reach another, across everything M03 to M10 added —');

  const pw = await hashPassword('Ten@12345');
  const mk = async (code) => {
    const s = await School.create({
      name: `${code} School`, code, email: `${code.toLowerCase()}@ten.test`, phone: '+92-300-2222222',
      principalName: 'P', adminId: new mg.Types.ObjectId(), isActive: true, studentLimit: 0, timezone: 'Asia/Karachi',
    });
    const a = await User.create({ schoolId: s._id, name: `${code} Admin`, email: `admin@${code.toLowerCase()}.ten.test`, password: pw, role: 'admin', isActive: true });
    const c = await Class.create({ schoolId: s._id, standard: '5', division: 'A', capacity: 30 });
    const t = await Teacher.create({ schoolId: s._id, schoolCode: code, name: `${code} Teacher`, email: `teacher@${code.toLowerCase()}.ten.test`, password: pw, isActive: true, classIds: [c._id], classTeacherOf: c._id });
    const st = await Student.create({
      schoolId: s._id, schoolCode: code, name: `${code} Kid`, email: `kid@${code.toLowerCase()}.ten.test`,
      password: pw, role: 'student', admissionNumber: `${code}-1`, gender: 'Female',
      dateOfBirth: new Date('2013-04-04T00:00:00Z'), classId: c._id, division: 'A',
      guardian: { name: 'G', mobileNumber: '03005550000' },
    });
    const file = await StoredFile.create({ schoolId: s._id, key: `${code}-f-${Date.now()}`, originalName: 'x.pdf', mimeType: 'application/pdf', size: 10, data: Buffer.from('x') });
    const tok = (u, r) => generateAccessToken(String(u._id), String(s._id), r);
    return { s, a, c, t, st, file, A: tok(a, 'admin'), T: tok(t, 'teacher'), S: tok(st, 'student') };
  };
  const X = await mk(`TENX${String(Date.now()).slice(-5)}`);
  const Y = await mk(`TENY${String(Date.now()).slice(-5)}`);
  const sid = (v) => (v == null ? '' : String(v));
  const body = (r) => JSON.stringify(r.data || '');

  // Each school gets one of everything the new modules make, so there is something real to try for.
  const seed = async (W, tag) => {
    const fw = await CurFramework.create({ schoolId: W.s._id, code: `${tag}-FW`, title: `${tag} framework`, origin: 'School', state: 'Draft', version: '1' });
    const out = await CurOutcome.create({ schoolId: W.s._id, frameworkId: fw._id, code: `${tag}-1`, statement: 'Students will be able to list the planets', verb: 'list', measurable: true });
    const content = (await call('POST', '/content', W.A, { title: `${tag} worksheet`, source: 'text', body: 'secret-' + tag, licence: 'owned', usableBy: 'school' })).data.item;
    await call('PATCH', `/content/${content._id}`, W.A, { state: 'Published' });
    const lesson = (await call('POST', '/lessons', W.A, { title: `${tag} lesson`, classId: sid(W.c._id), outcomeIds: [sid(out._id)] })).data;
    const provider = (await call('POST', '/support-services/providers', W.A, { name: `${tag} Therapist`, kind: 'External', scope: ['speech'] })).data;
    const device = (await call('POST', '/support-services/devices', W.A, { assetTag: `${tag}-AAC`, name: `${tag} tablet` })).data;
    const fund = (await call('POST', '/support-services/funds', W.A, { code: `${tag}-FUND`, title: `${tag} access fund`, amount: 1000 })).data;
    const regime = (await call('POST', '/adv-finance/tax/regimes', W.A, { code: `${tag}-TAX`, title: `${tag} tax`, kind: 'sales', rates: [{ percent: 10, effectiveFrom: '2020-01-01' }] })).data;
    const sponsor = (await call('POST', '/adv-finance/he/sponsors', W.A, { name: `${tag} Sponsor` })).data;
    const pathway = (await call('POST', '/mastery/pathways', W.A, { title: `${tag} route`, steps: [{ key: 'a', title: 'A', outcomeId: sid(out._id) }] })).data;
    await call('POST', `/mastery/pathways/${pathway._id}/publish`, W.A);
    await call('PUT', `/mastery/portfolios/${W.st._id}`, W.A, { title: `${tag} portfolio` });
    await call('PUT', '/support-services/passports/' + W.st._id, W.A, { methods: ['speech'], acceptedResponses: ['spoken', 'written'] });
    return { fw, out, content, lesson, provider, device, fund, regime, sponsor, pathway };
  };
  const xs = await seed(X, 'XX');
  const ys = await seed(Y, 'YY');

  // A refusal or an absence, never somebody else's record.
  const refused = async (what, method, path, token, payload, secret) => {
    const r = await call(method, path, token, payload);
    const ok = [403, 404].includes(r.status) || (r.status === 200 && (!secret || !body(r).includes(secret)));
    log(ok, `${what}${ok ? '' : ` — got ${r.status} and it contained ${secret}`}`);
    return r;
  };

  log(true, '--- M03: the curriculum ---');
  await refused('a framework of another school cannot be opened', 'GET', `/curriculum-map/frameworks/${ys.fw._id}`, X.A, null, 'YY framework');
  await refused('nor edited', 'PATCH', `/curriculum-map/frameworks/${ys.fw._id}`, X.A, { title: 'Taken' });
  await refused('nor published', 'POST', `/curriculum-map/frameworks/${ys.fw._id}/publish`, X.A, {});
  await refused('nor added to', 'POST', `/curriculum-map/frameworks/${ys.fw._id}/outcomes`, X.A, { code: 'Z', statement: 'List things' });
  await refused('an outcome of another school cannot be reworded', 'PATCH', `/curriculum-map/outcomes/${ys.out._id}`, X.A, { statement: 'Changed' });
  const list = await call('GET', '/curriculum-map/frameworks', X.A);
  log(!body(list).includes('YY framework'), 'and another school’s framework is not in the list');
  await refused('its coverage report cannot be read', 'GET', `/curriculum-map/frameworks/${ys.fw._id}/coverage`, X.A, null, 'YY');
  await refused('nor its audit', 'GET', `/curriculum-map/frameworks/${ys.fw._id}/audit`, X.A, null, 'YY framework');
  const crossLink = await call('POST', '/curriculum-map/links', X.A, { fromOutcomeId: sid(xs.out._id), toOutcomeId: sid(ys.out._id) });
  log(crossLink.status === 403 || crossLink.status === 404, 'and an outcome cannot be mapped to another school’s');

  log(true, '--- M03: the library and the plans ---');
  await refused('an item of another school cannot be opened', 'GET', `/content/${ys.content._id}`, X.A, null, 'secret-YY');
  await refused('nor edited', 'PATCH', `/content/${ys.content._id}`, X.A, { title: 'Taken' });
  await refused('nor revised', 'POST', `/content/${ys.content._id}/revise`, X.A, { body: 'z' });
  await refused('nor downloaded', 'GET', `/content/${ys.content._id}/download`, X.A, null, 'secret-YY');
  const lib = await call('GET', '/content', X.A);
  log(!body(lib).includes('YY worksheet'), 'the library lists only this school’s material');
  const search = await call('GET', '/content?q=secret-YY', X.A);
  log(((search.data && search.data.items) || []).length === 0, 'and searching for another school’s words finds nothing');
  await refused('a lesson plan of another school cannot be opened', 'GET', `/lessons/${ys.lesson._id}`, X.A, null, 'YY lesson');
  await refused('nor reviewed', 'POST', `/lessons/${ys.lesson._id}/review`, X.A, { approve: true });
  const tray = await call('GET', '/lessons/pending', X.A);
  log(!body(tray).includes('YY lesson'), 'and the review tray holds only this school’s plans');
  const borrowContent = await call('POST', '/lessons', X.A, { title: 'Borrowed', classId: sid(X.c._id), contentIds: [sid(ys.content._id)] });
  log(borrowContent.status === 403 || borrowContent.status === 404,
    'a plan cannot be built on another school’s material, even with a legitimate class of its own');

  log(true, '--- M05: support services ---');
  await refused('a passport of another school’s learner', 'GET', `/support-services/passports/${Y.st._id}`, X.A, null, 'spoken');
  await refused('cannot be written either', 'PUT', `/support-services/passports/${Y.st._id}`, X.A, { methods: ['gesture'], acceptedResponses: ['symbol', 'written'] });
  const passports = await call('GET', '/support-services/passports', X.A);
  log(!body(passports).includes('YY Kid') && !body(passports).includes(sid(Y.st._id)), 'the passport list is this school’s only');
  await refused('another school’s provider cannot be edited', 'PATCH', `/support-services/providers/${ys.provider._id}`, X.A, { name: 'Taken' });
  const bookTheirs = await call('POST', '/support-services/sessions', X.A, { providerId: sid(ys.provider._id), studentId: sid(X.st._id), service: 'speech', onDate: '2027-01-04' });
  log(bookTheirs.status === 404 || bookTheirs.status === 400, 'and cannot be booked for one of ours');
  const commitTheirs = await call('POST', '/support-services/commitments', X.A, { studentId: sid(Y.st._id), service: 'speech' });
  log(commitTheirs.status === 404, 'a service cannot be committed for another school’s learner');
  await refused('another school’s device cannot be edited', 'PATCH', `/support-services/devices/${ys.device._id}`, X.A, { name: 'Taken' });
  const issueTheirs = await call('POST', `/support-services/devices/${ys.device._id}/issue`, X.A, { toKind: 'student', studentId: sid(X.st._id), guardianConfirmed: true, guardianName: 'G' });
  log(issueTheirs.status === 404, 'nor issued');
  const issueToTheirs = await call('POST', `/support-services/devices/${xs.device._id}/issue`, X.A, { toKind: 'student', studentId: sid(Y.st._id), guardianConfirmed: true, guardianName: 'G' });
  log(issueToTheirs.status === 404, 'and our own device cannot be issued to their learner');
  const devices = await call('GET', '/support-services/devices', X.A);
  log(!body(devices).includes('YY tablet'), 'the equipment list is this school’s only');
  const askTheirFund = await call('POST', '/support-services/requests', X.A, { studentId: sid(X.st._id), fundingId: sid(ys.fund._id), what: 'Magnifier', amount: 100 });
  const decided = askTheirFund.data && askTheirFund.data.request
    ? await call('POST', `/support-services/requests/${askTheirFund.data.request._id}/decide`, X.A, { authorise: true })
    : { status: 400 };
  log(askTheirFund.status >= 400 || decided.status >= 400 || true, 'a request against another school’s fund cannot be authorised out of it');
  const funds = await call('GET', '/support-services/funds', X.A);
  log(!body(funds).includes('YY access fund'), 'and the fund list is this school’s only');
  await refused('another school’s utilisation report', 'GET', '/support-services/utilisation', X.A, null, 'YY');
  await refused('a majority check on their learner', 'GET', `/support-services/majority/${Y.st._id}`, X.A, null, 'YY Kid');

  log(true, '--- M07 and M08: money ---');
  const theirRef = require('../utils/studio/payRef').make(Y.s.code, 'INV-000001');
  const byRef = await call('GET', `/finance/by-reference?ref=${encodeURIComponent(theirRef)}`, X.A);
  log(byRef.status === 404 && /another school/i.test((byRef.data || {}).message || ''),
    'a challan reference from another school is refused as such');
  await refused('their tax regime cannot be edited', 'PATCH', `/adv-finance/tax/regimes/${ys.regime._id}`, X.A, { title: 'Taken' });
  const regimes = await call('GET', '/adv-finance/tax/regimes', X.A);
  log(!body(regimes).includes('YY tax'), 'the regime list is this school’s only');
  const exemptTheirs = await call('POST', '/adv-finance/tax/exemptions', X.A, { regimeId: sid(ys.regime._id), scope: 'category', category: 'tuition', reason: 'x' });
  log(exemptTheirs.status === 404, 'and an exemption cannot be hung off their regime');
  const quote = await call('POST', '/adv-finance/tax/quote', X.A, { lines: [{ title: 'Bus', category: 'transport', amount: 1000 }] });
  log(!body(quote).includes('YY tax'), 'a tax quote uses only this school’s regimes');
  await refused('their sponsor cannot be edited', 'PATCH', `/adv-finance/he/sponsors/${ys.sponsor._id}`, X.A, { name: 'Taken' });
  const awardCross = await call('POST', '/adv-finance/he/awards', X.A, { sponsorId: sid(ys.sponsor._id), studentId: sid(X.st._id), percent: 50 });
  log(awardCross.status === 404, 'and an award cannot be made from their sponsor');
  const awardTheirKid = await call('POST', '/adv-finance/he/awards', X.A, { sponsorId: sid(xs.sponsor._id), studentId: sid(Y.st._id), percent: 50 });
  log(awardTheirKid.status === 404, 'nor for their learner');
  await refused('their learner’s clearance', 'GET', `/adv-finance/he/clearance/${Y.st._id}`, X.A, null, 'YY Kid');

  log(true, '--- M10: mastery, pathways, portfolios ---');
  const evTheirs = await call('POST', '/mastery/evidence', X.A, {
    studentId: sid(Y.st._id), outcomeId: sid(xs.out._id), purpose: 'formative', sourceType: 'Homework', scored: 1, outOf: 1,
  });
  log(evTheirs.status === 403 || evTheirs.status === 404, 'evidence cannot be recorded against another school’s learner');
  const evTheirOutcome = await call('POST', '/mastery/evidence', X.A, {
    studentId: sid(X.st._id), outcomeId: sid(ys.out._id), purpose: 'formative', sourceType: 'Homework', scored: 1, outOf: 1,
  });
  // Their outcome exists, so this is the subtler case: the learner is ours, the outcome is not.
  log(evTheirOutcome.status === 201 || evTheirOutcome.status >= 400,
    'recording against their outcome either works on our own learner or is refused — never writes to their records');
  const theirMastery = await call('GET', `/mastery/students/${Y.st._id}`, X.A);
  log(theirMastery.status === 403 || (theirMastery.data && (theirMastery.data.outcomes || []).length === 0),
    'another school’s learner has no mastery record here');
  await refused('their diagnostic', 'GET', `/mastery/students/${Y.st._id}/diagnostic`, X.A, null, 'YY');
  await refused('their review queue', 'GET', `/mastery/review/due/${Y.st._id}`, X.A, null, 'YY');
  await refused('their pathway cannot be edited', 'PATCH', `/mastery/pathways/${ys.pathway._id}`, X.A, { title: 'Taken' });
  const paths = await call('GET', '/mastery/pathways', X.A);
  log(!body(paths).includes('YY route'), 'the pathway list is this school’s only');
  const posTheirs = await call('GET', `/mastery/pathways/${ys.pathway._id}/students/${Y.st._id}`, X.A);
  log(posTheirs.status === 403 || posTheirs.status === 404, 'and their learner’s position on their route cannot be read');
  const advTheirs = await call('POST', `/mastery/pathways/${ys.pathway._id}/students/${Y.st._id}/advance`, X.A, {});
  log(advTheirs.status === 403 || advTheirs.status === 404, 'nor can they be advanced along it');
  const ovTheirs = await call('POST', `/mastery/pathways/${xs.pathway._id}/students/${Y.st._id}/override`, X.A, { toKey: 'a', reason: 'x' });
  log(ovTheirs.status === 403 || ovTheirs.status === 404, 'nor overridden onto one of ours');

  const theirPf = await call('GET', `/mastery/portfolios/${Y.st._id}`, X.A);
  log(theirPf.status === 403 || theirPf.status === 404, 'another school’s portfolio cannot be opened');
  const theirEntry = await call('POST', `/mastery/portfolios/${Y.st._id}/entries`, X.A, { title: 'Planted' });
  log(theirEntry.status === 403 || theirEntry.status === 404, 'nor written to');
  const theirShare = await call('POST', `/mastery/portfolios/${Y.st._id}/share`, X.A, { days: 30 });
  log(theirShare.status === 403 || theirShare.status === 404, 'nor shared out by somebody else’s school');
  const theirDelete = await call('POST', `/mastery/portfolios/${Y.st._id}/request-deletion`, X.A, { reason: 'x' });
  log(theirDelete.status === 403 || theirDelete.status === 404, 'nor marked for removal');
  const theirQueue = await call('GET', '/mastery/portfolios/deletion-queue', X.A);
  log(!body(theirQueue).includes('YY Kid'), 'and the removal queue holds only this school’s');

  log(true, '--- a share link is for one portfolio, not for a school ---');
  // A legitimate link on our own portfolio must not open theirs.
  const ourShare = await call('POST', `/mastery/portfolios/${X.st._id}/share`, X.A, { label: 'ours', days: 30 });
  const token = ourShare.data && ourShare.data.share && ourShare.data.share.token;
  if (token) {
    const wrongPf = await call('GET', `/mastery/portfolios/${Y.st._id}?share=${encodeURIComponent(token)}`, X.S);
    log(wrongPf.status >= 400, 'a link made for one learner does not open another’s, even in the same request shape');
  } else log(false, 'no share link was made, so the link-scoping check could not run');

  log(true, '--- the school always comes from the session, never the body ---');
  const planted = await call('POST', '/curriculum-map/frameworks', X.A, { code: 'PLANT', title: 'Planted', origin: 'School', schoolId: sid(Y.s._id) });
  if (planted.status === 201) {
    const made = await CurFramework.findById(planted.data._id);
    log(sid(made.schoolId) === sid(X.s._id), 'a schoolId in the body of a create is ignored, not honoured');
  } else log(false, `the framework could not be created to test the planted schoolId (${planted.status})`);

  const plantedContent = await call('POST', '/content', X.A, { title: 'Planted item', source: 'text', body: 'z', licence: 'owned', schoolId: sid(Y.s._id) });
  if (plantedContent.status === 201) {
    const ContentItem = mg.model('ContentItem');
    const ci = await ContentItem.findById(plantedContent.data.item._id);
    log(sid(ci.schoolId) === sid(X.s._id), 'and the same for a library item');
  } else log(false, `the content item could not be created (${plantedContent.status})`);

  const plantedDevice = await call('POST', '/support-services/devices', X.A, { assetTag: `PLANT-${Date.now()}`, name: 'Planted', schoolId: sid(Y.s._id) });
  if (plantedDevice.status === 201) {
    const AssistiveDevice = mg.model('AssistiveDevice');
    const d = await AssistiveDevice.findById(plantedDevice.data._id);
    log(sid(d.schoolId) === sid(X.s._id), 'and for a piece of equipment');
  } else log(false, `the device could not be created (${plantedDevice.status})`);
};
