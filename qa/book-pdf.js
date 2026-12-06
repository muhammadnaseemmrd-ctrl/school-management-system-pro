// Recording a book from its PDF: attach the file, and read the chapter list out of it.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5001';
const PDF = '/tmp/class8-maths-star.pdf';
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'admin@demo.school');
  await pg.fill('input[type="password"]', 'Demo@1234');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/admin/, { timeout: 20000 });
  await pg.goto(BASE + '/admin/dashboard#/books');
  await pg.waitForTimeout(4000);
  ok(/Books and chapters/i.test(await pg.evaluate(() => document.body.innerText)), 'the Books screen is open');

  await pg.locator('button', { hasText: /Record a book/i }).first().click();
  await pg.waitForTimeout(1500);
  let text = await pg.evaluate(() => document.body.innerText);
  ok(/The book itself/i.test(text), 'the form offers a place for the book itself');
  ok(/Upload the book as a PDF/i.test(text), 'with an upload control');
  ok(/Read them from a PDF/i.test(text), 'and a way to read the chapters out of a PDF');

  /* read the chapters straight out of the PDF */
  const readInput = pg.locator('input[type="file"]').nth(1);
  const [readRes] = await Promise.all([
    pg.waitForResponse((r) => r.url().includes('/curriculum/books/read-contents'), { timeout: 45000 }).catch(() => null),
    readInput.setInputFiles(PDF),
  ]);
  ok(readRes && readRes.status() === 200, `the PDF is read in the browser and its text sent to be parsed -> ${readRes ? readRes.status() : 'no request'}`);
  await pg.waitForTimeout(2500);
  const titles = await pg.locator('input[placeholder="Chapter title"]').evaluateAll((els) => els.map((e) => e.value));
  ok(titles.length === 8, `all eight chapters came out of the PDF (${titles.length})`);
  ok(titles[0] === 'Rational Numbers', `chapter 1 is "${titles[0]}"`);
  ok(titles[7] === 'Fundamentals of Geometry', `chapter 8 is "${titles[7]}"`);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Read from the contents page, in the first .* pages? of/i.test(text), 'and it says it came from the contents page, and how much it read');
  ok(/Check these against the book before saving/i.test(text), 'with the reminder to check them');
  await pg.screenshot({ path: '/tmp/book-read-pdf.png' });

  /* attach the file itself */
  const upInput = pg.locator('input[type="file"]').first();
  const [upRes] = await Promise.all([
    pg.waitForResponse((r) => r.url().includes('/api/upload'), { timeout: 45000 }).catch(() => null),
    upInput.setInputFiles(PDF),
  ]);
  ok(upRes && upRes.status() === 200, `the PDF uploads -> ${upRes ? upRes.status() : 'no request'}`);
  await pg.waitForTimeout(2500);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/class8-maths-star\.pdf/i.test(text), 'and is shown attached by name');
  ok(/2 pages/.test(text) && /KB/.test(text), "with its page count and a readable size, not 0.0 MB");

  /* topics */
  const topicBox = pg.locator('input[placeholder*="Topics inside this chapter"]').first();
  ok(await topicBox.count() === 1, 'each chapter has a topics field');
  await topicBox.fill('fractions, decimals, the number line');

  /* fill the rest and save */
  await pg.fill('input[value=""] >> nth=0', '').catch(() => {});
  const series = pg.locator('input').nth(0);
  await series.fill('Star');
  await pg.locator('input').nth(1).fill('2026');
  await pg.locator('input').nth(2).fill('Star Publishers');
  const selects = pg.locator('select');
  await selects.nth(0).selectOption({ label: 'Mathematics' });
  await selects.nth(1).selectOption('8');
  const [saveRes] = await Promise.all([
    pg.waitForResponse((r) => r.url().includes('/curriculum/books') && r.request().method() === 'POST' && !r.url().includes('read-contents'), { timeout: 30000 }).catch(() => null),
    pg.locator('button', { hasText: /^\s*Save\s*$/ }).first().click(),
  ]);
  ok(saveRes && saveRes.status() === 201, `the book saves -> ${saveRes ? saveRes.status() : 'no request'}`);
  await pg.waitForTimeout(3000);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Star \(2026\)/.test(text), 'and is listed');

  /* reopen: the file and the topics are still there */
  await pg.locator('button', { hasText: /Star \(2026\)/ }).first().click();
  await pg.waitForTimeout(3000);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/class8-maths-star\.pdf/i.test(text), 'reopening the book shows the PDF still attached');
  const link = pg.locator('a', { hasText: /class8-maths-star\.pdf/i }).first();
  const href = await link.getAttribute('href');
  ok(/\/api\/files\/stored\/|res\.cloudinary\.com/.test(href || ''), `and it links to the stored file (${(href || '').slice(0, 48)}…)`);
  const r = await pg.request.get(href.startsWith('http') ? href : BASE + href);
  ok(r.status() === 200 && (r.headers()['content-type'] || '').includes('pdf'), `the link opens the actual PDF -> ${r.status()} ${r.headers()['content-type']}`);
  const topicVal = await pg.locator('input[placeholder*="Topics inside this chapter"]').first().inputValue();
  ok(topicVal === 'fractions, decimals, the number line', `and the topics survived the round trip ("${topicVal}")`);
  await pg.screenshot({ path: '/tmp/book-saved.png' });

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
