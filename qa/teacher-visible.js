// Bug 1: a teacher added with nothing assigned has to be visible in the Teachers tab.
// Bug 3: the yearly-lectures config must accept a blank total and a custom lecture length.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';
const api = async (p, { token, method = 'GET', body } = {}) => {
  const r = await fetch(BASE + '/api' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {} return { status: r.status, d };
};
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
  const at = (await api('/auth/login', { method: 'POST', body: { email: 'admin@demo.school', password: 'Demo@1234', schoolCode: 'DEMO01' } })).d; const tok = at?.token || at?.accessToken;

  // A teacher with no class and no subject — the case that rendered nowhere.
  const email = `bilal.qa.${Date.now()}@demo.school`;
  const made = await api('/teachers', { token: tok, method: 'POST', body: { name: 'Muhammad Bilal', email, password: 'Teach@123', phone: '03001234567' } });
  ok(made.status === 201, `added a teacher with nothing assigned -> ${made.status}`);
  const id = made.d?.teacher?._id;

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
  let text = await pg.evaluate(() => document.body.innerText);
  ok(/Teachers by Standard/i.test(text), 'the Teachers tab is open');
  ok(text.includes('Muhammad Bilal'), 'the teacher with nothing assigned is visible on the screen');
  ok(/not yet assigned to any standard/i.test(text), 'and is listed under "Not yet assigned to any standard"');
  await pg.screenshot({ path: '/tmp/teachers-tab.png', fullPage: false });

  // Now give them a class and check they move into that standard.
  const cls = (await api('/classes', { token: tok })).d?.classes?.[0];
  await api(`/teachers/${id}`, { token: tok, method: 'PUT', body: { isClassTeacher: true, classTeacherStandard: cls.standard, classTeacherDivision: cls.division } });
  await pg.reload(); await pg.waitForTimeout(4000);
  // open the standard they now belong to
  const header = pg.locator('button').filter({ hasText: new RegExp(`Standard ${cls.standard}\\b`) }).first();
  ok(await header.count() > 0, `the "Standard ${cls.standard}" group is on the screen`);
  const headerText = await header.innerText();
  ok(/[1-9]\d* teacher/.test(headerText), `and its teacher count is no longer zero (${headerText.replace(/\n/g, ' · ')})`);
  await header.click(); await pg.waitForTimeout(1500);
  text = await pg.evaluate(() => document.body.innerText);
  ok(text.includes('Muhammad Bilal'), 'the class teacher appears inside that standard');

  /* Bug 3: the subject form */
  await pg.goto(BASE + '/admin/dashboard#/subjects');
  await pg.waitForTimeout(3500);
  const addBtn = pg.locator('button').filter({ hasText: /Add Subject/i }).first();
  ok(await addBtn.count() > 0, 'the Subjects tab has an Add Subject button');
  await addBtn.click(); await pg.waitForTimeout(1200);
  // pick a standard so the lectures panel appears
  // the standards are a checkbox list; tick the first one to open the lectures panel
  const boxes = pg.locator('input[type="checkbox"]');
  ok(await boxes.count() > 0, `the modal offers standards to tick (${await boxes.count()})`);
  await boxes.first().check({ force: true });
  await pg.waitForTimeout(1200);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Standard-wise Yearly Lectures/i.test(text), 'the yearly lectures panel is shown');
  ok(/Total Yearly:\s*\(optional\)/i.test(text), 'the total is labelled optional');
  const totalInput = pg.locator('input[placeholder="Leave blank"]').first();
  ok(await totalInput.count() > 0, 'and its box no longer demands a figure');
  ok(!(await totalInput.evaluate((el) => el.required)), 'the total input is not required');
  const sel = pg.locator('select').filter({ hasText: /30m/ }).first();
  const opts = await sel.evaluate((el) => [...el.options].map((o) => o.text));
  ok(opts.some((o) => /custom/i.test(o)), `the duration list offers a custom entry (${opts.join(', ')})`);
  await sel.selectOption({ label: opts.find((o) => /custom/i.test(o)) });
  await pg.waitForTimeout(700);
  const mins = pg.locator('input[placeholder="E.g., 35"]').first();
  ok(await mins.count() > 0, 'choosing Custom opens a minutes box');
  await mins.fill('35'); await pg.waitForTimeout(400);
  ok(await mins.inputValue() === '35', 'and a 35 minute lecture can be typed in');
  await pg.screenshot({ path: '/tmp/lectures-custom.png', fullPage: false });

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await api(`/teachers/${id}`, { token: tok, method: 'DELETE' });
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
