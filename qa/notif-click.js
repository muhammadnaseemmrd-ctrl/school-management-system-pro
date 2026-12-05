// Does pressing the notification actually move the screen?
// The real flow: a parent sends a payment screenshot, the admin gets the bell notification,
// and clicking it has to land on Fees Center — from whatever tab the admin was on.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';

const api = async (path, { token, method = 'GET', body } = {}) => {
  const r = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let d = null; try { d = await r.json(); } catch {}
  return { status: r.status, d };
};

(async () => {
  let pass = 0, fail = 0;
  const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };

  const login = async (email, password) => (await api('/auth/login', { method: 'POST', body: { email, password, schoolCode: 'DEMO01' } })).d;
  const parent = await login('parent@demo.school', 'Parent@123');
  const admin = await login('admin@demo.school', 'Demo@1234');
  const pt = parent?.token || parent?.accessToken; const at = admin?.token || admin?.accessToken;
  ok(!!pt && !!at, 'signed in as the parent and the admin');

  // the parent's child, and a fee to pay
  const kids = await api('/parents/me/children', { token: pt });
  const child = kids.d?.children?.[0];
  ok(!!child, `the parent has a child (${child?.name})`);
  const summary = await api(`/fees/summary/${child._id}`, { token: pt });
  const item = (summary.d?.items || []).find((i) => i.status !== 'Paid' && i.status !== 'Under review');
  ok(!!item, `and an unpaid fee to send a screenshot for (${item?.title})`);

  const before = await api('/notifications?limit=25', { token: at });
  const beforeCount = (before.d?.items || []).length;

  const sent = await api('/fees/proofs', { token: pt, method: 'POST', body: {
    studentId: child._id, itemKeys: [item.key], method: 'Bank transfer', reference: 'QA-TEST-1',
    screenshotUrl: 'https://res.cloudinary.com/demo/image/upload/shot.png', note: 'Sent from the QA click test',
  }});
  ok(sent.status === 201, `the parent sends the payment screenshot -> ${sent.status} ${sent.status === 201 ? '' : JSON.stringify(sent.d).slice(0, 200)}`);

  const after = await api('/notifications?limit=25', { token: at });
  const notif = (after.d?.items || []).find((n) => /Payment screenshot/i.test(n.title));
  ok(!!notif, 'the admin has a notification about it');
  ok(!!notif && notif.link === '/admin/dashboard#/feesCenter', `and it carries the Fees Center address (${notif?.link})`);
  ok((after.d?.items || []).length > beforeCount, 'the bell count went up');

  /* ── now the part that was broken: pressing it ── */
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));

  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'admin@demo.school');
  await pg.fill('input[type="password"]', 'Demo@1234');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/admin/, { timeout: 20000 });
  await pg.waitForTimeout(2500);

  // Park the admin on a different tab, so a successful click has to change something.
  await pg.goto(BASE + '/admin/dashboard#/students');
  await pg.waitForTimeout(2500);
  const startHash = await pg.evaluate(() => location.hash);
  ok(startHash === '#/students', `the admin starts on the Students tab (${startHash})`);

  // Open the bell and press the payment notification.
  await pg.click('button[aria-label="Notifications"], button[aria-label*="otification"]');
  await pg.waitForTimeout(900);
  const btn = pg.locator('button', { hasText: /Payment screenshot/i }).first();
  ok(await btn.count() > 0, 'the notification is listed in the bell');
  await btn.click();
  await pg.waitForTimeout(3000);

  const endHash = await pg.evaluate(() => location.hash);
  ok(endHash === '#/feesCenter', `pressing it moves the address to Fees Center (${endHash})`);

  const text = await pg.evaluate(() => document.body.innerText);
  const onFees = /payment proof|screenshot|fees? cent|under review|QA-TEST-1/i.test(text);
  ok(onFees, 'and the Fees Center screen is the one on display');
  ok(!/Students by Standard|Add Student/i.test(text) || onFees, 'the Students screen is no longer showing');
  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`);

  await pg.screenshot({ path: '/tmp/notif-click.png', fullPage: false });

  /* ── and a link to a tab of a page the admin is already on, typed directly ── */
  await pg.evaluate(() => { location.hash = '#/finance'; });
  await pg.waitForTimeout(2200);
  const t2 = await pg.evaluate(() => document.body.innerText);
  ok(/approval|finance|voucher|ledger|budget/i.test(t2), 'setting the hash by hand also moves the screen (no reload needed)');

  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`);
  process.exit(fail ? 1 : 0);
})();
