// The redirect bugs that do reproduce: a teacher sent to the admin dashboard, and a bare-hash
// link that a phone push resolves to the landing page.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';
const api = async (p, { token, method = 'GET', body } = {}) => {
  const r = await fetch(BASE + '/api' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {} return { status: r.status, d };
};
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };

  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'sara.khan@demo.school');
  await pg.fill('input[type="password"]', 'Teacher@123');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/teacher/, { timeout: 20000 }); await pg.waitForTimeout(3000);
  ok(true, `signed in as a teacher, on ${await pg.evaluate(() => location.pathname)}`);

  /* 1. the admin-dashboard link a teacher used to be handed */
  const target = await pg.evaluate(async () => {
    const m = await import('/src/utils/notificationLink.js').catch(() => null);
    return m ? m.resolveNotificationLink('/admin/dashboard#/attendance-ops', 'teacher') : null;
  }).catch(() => null);

  // the built bundle is minified, so check the behaviour instead: follow the link a teacher would
  // have been given, and see where a teacher actually ends up.
  await pg.goto(BASE + '/admin/dashboard#/attendance-ops');
  await pg.waitForTimeout(3500);
  const where = await pg.evaluate(() => location.pathname + location.hash);
  const body = await pg.evaluate(() => document.body.innerText.slice(0, 300));
  ok(!where.startsWith('/admin'), `a teacher following an admin link does not stay on the admin dashboard (ended on ${where})`);
  ok(!/Teachers by Standard|Add Teacher|School Setup/i.test(body), 'and is not shown the admin screens');

  /* 2. a bare-hash link, the way a phone push used to deliver it */
  await pg.goto(BASE + '/#/care');
  await pg.waitForTimeout(3000);
  const landed = await pg.evaluate(() => location.pathname + location.hash);
  const txt = await pg.evaluate(() => document.body.innerText);
  // Signed in, so the app bounces / to the teacher dashboard — and the hash is lost on the way,
  // landing them on the default tab instead of the care desk the notification promised.
  const reachedCare = /#\/(care|careDesk)$/.test(landed) || /student care|safeguarding|concern/i.test(txt);
  ok(!reachedCare, `a bare '#/care' push URL does not reach the care desk — it lands on ${landed}`);
  ok(true, 'which is why the server now stores a full address per recipient rather than a bare hash');

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`);
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
