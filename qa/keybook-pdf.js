// A book with no contents page — a key book, or any book of solved exercises — still has to give
// up its chapter list. Reading the front of one finds the exercise numbers; the units are found by
// walking the book instead.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1450, height: 1000 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'admin@demo.school');
  await pg.fill('input[type="password"]', 'Demo@1234');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/admin/, { timeout: 20000 });
  await pg.waitForTimeout(3000);   // let the post-login redirect settle, or the hash is dropped
  await pg.goto(BASE + '/admin/dashboard#/books');
  await pg.waitForTimeout(9000);
  const rec = pg.locator('button', { hasText: /Record a book/i }).first();
  if (!(await rec.count())) { console.log('PAGE:', (await pg.evaluate(() => document.body.innerText)).slice(0, 400)); }
  await rec.click({ timeout: 20000 });
  await pg.waitForTimeout(1500);

  const readInput = pg.locator('input[type="file"]').nth(1);
  await readInput.setInputFiles('/tmp/keybook-like.pdf');
  await pg.waitForTimeout(12000);

  const titles = await pg.locator('input[placeholder="Chapter title"]').evaluateAll((els) => els.map((e) => e.value));
  ok(titles.length === 10, `all ten units came out of a book with no contents page (${titles.length})`);
  ok(titles[0] === 'Sets', `unit 1 is "${titles[0]}"`);
  ok(titles[1] === 'Real Numbers', `unit 2 is "${titles[1]}"`);
  ok(titles[9] === 'Data Handling', `unit 10 is "${titles[9]}"`);
  ok(!titles.some((t) => /following|how many|^find|:$/i.test(t)), 'and not one exercise question is listed as a chapter');

  const text = await pg.evaluate(() => document.body.innerText);
  ok(/no contents page listing page numbers/i.test(text), 'the screen says the contents page was missing and what it did instead');
  ok(/Check the numbers and names against the book/i.test(text), 'and still says to check them');
  await pg.screenshot({ path: '/tmp/keybook-units.png' });

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
