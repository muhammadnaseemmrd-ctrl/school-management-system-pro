// The Teachers page: search, a documents button on every teacher, and a popup that offers a
// choice of document rather than only a staff badge.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';
const api = async (p, { token, method = 'GET', body } = {}) => {
  const r = await fetch(BASE + '/api' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {} return { status: r.status, d };
};
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
  const lg = (await api('/auth/login', { method: 'POST', body: { email: 'admin@demo.school', password: 'Demo@1234', schoolCode: 'DEMO01' } })).d;
  const tok = lg?.token || lg?.accessToken;
  await api('/studio/templates', { token: tok });   // seed the originals

  // one teacher with nothing assigned, so both sections are on screen
  const made = await api('/teachers', { token: tok, method: 'POST', body: { name: 'Zunaira Unassigned', email: `zu.${Date.now()}@demo.school`, password: 'Teach@123' } });
  ok(made.status === 201, 'added an unassigned teacher for the test');
  const tid = made.d?.teacher?._id;

  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'admin@demo.school');
  await pg.fill('input[type="password"]', 'Demo@1234');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/admin/, { timeout: 20000 });
  await pg.goto(BASE + '/admin/dashboard#/teachers');
  await pg.waitForTimeout(4000);

  /* search */
  const box = pg.locator('input[aria-label="Search teachers"]');
  ok(await box.count() === 1, 'the Teachers page has a search box');
  let text = await pg.evaluate(() => document.body.innerText);
  ok(text.includes('Zunaira Unassigned'), 'the unassigned teacher is listed before searching');
  ok(/Not yet assigned to any standard/i.test(text), 'and the unassigned section is there');

  await box.fill('Sara'); await pg.waitForTimeout(1200);
  text = await pg.evaluate(() => document.body.innerText);
  ok(text.includes('Sara'), 'searching "Sara" shows Sara');
  ok(!text.includes('Zunaira Unassigned'), 'and hides the teachers who do not match');
  ok(!/Not yet assigned to any standard/i.test(text), 'the unassigned section drops out when nothing there matches');

  await box.fill('zzzznothing'); await pg.waitForTimeout(1200);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/No teacher matches/i.test(text), 'a search with no matches says so instead of showing empty standards');
  await pg.locator('button', { hasText: /Clear the search/i }).first().click();
  await pg.waitForTimeout(1200);
  ok((await box.inputValue()) === '', 'and the search can be cleared');
  await pg.screenshot({ path: '/tmp/teachers-search.png' });

  /* an assigned teacher has the documents button too */
  await box.fill('Sara'); await pg.waitForTimeout(1500);
  const docBtns = pg.locator('button[title="Badge, certificates and letters"]');
  const n = await docBtns.count();
  ok(n > 0, `assigned teachers have a documents button (${n} on screen)`);

  await docBtns.first().click();
  await pg.waitForTimeout(3000);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Documents for/i.test(text), 'it opens the documents popup');
  ok(/Make a new one/i.test(text), 'which asks which one to make');
  // read the choices themselves, not the note underneath that explains the student ones
  const choices = await pg.locator('button').filter({ hasText: /Certificate|letter|badge/i }).allInnerTexts();
  const offered = choices.join(' | ');
  for (const want of [/Staff badge/i, /Certificate of Appreciation \(staff\)/i, /Staff letter/i]) {
    ok(want.test(offered), `  the popup offers ${want.source.replace(/[\\()]/g, '')}`);
  }
  ok(!/Leaving Certificate|Character Certificate|Conduct Certificate/i.test(offered),
    `  and offers no student certificate as a choice (${choices.length} choices)`);
  ok(/written for students rather than this person/i.test(text),
    '  and says plainly that the student designs exist but are not for this person');
  await pg.screenshot({ path: '/tmp/teacher-docs.png' });

  // actually make one
  const certBtn = pg.locator('button').filter({ hasText: /Certificate of Appreciation \(staff\)/i }).first();
  await certBtn.click();
  await pg.waitForTimeout(1200);
  // a certificate of appreciation is refused without a citation, so the popup has to ask for one
  const cit = pg.locator('#doc-citation');
  ok(await cit.count() === 1, 'choosing a certificate asks what it is for');
  const makeIt = pg.locator('button', { hasText: /^\s*Make it\s*$/ }).first();
  ok(await makeIt.isDisabled(), 'and will not make it until that line is written');
  await cit.fill('ten years of outstanding service to the school');
  await pg.waitForTimeout(400);
  const [issueRes] = await Promise.all([
    pg.waitForResponse((r) => r.url().includes('/api/studio/issue'), { timeout: 20000 }).catch(() => null),
    makeIt.click(),
  ]);
  ok(issueRes && issueRes.status() === 201, `pressing it issues the certificate -> ${issueRes ? issueRes.status() : 'no request'}`);
  await pg.waitForTimeout(3500);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/CRT-\d{4}-\d+/.test(text), `and it appears under Already issued with its serial (${(text.match(/CRT-\d{4}-\d+/) || ['none'])[0]})`);

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await api(`/teachers/${tid}`, { token: tok, method: 'DELETE' });
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
