// From a question to a term paper, the whole way, in the browser.
// The chain is: a book with chapters -> the chapter marked taught -> a question tagged to that
// book and chapter -> the question made active -> a paper drawn from it.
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
  const subject = ((await api('/subjects', { token: tok })).d.subjects || []).find((s) => /math/i.test(s.name));
  const cls = ((await api('/classes', { token: tok })).d.classes || [])[0];
  const book = (await api('/curriculum/books', { token: tok, method: 'POST', body: {
    series: 'Star', edition: '12', publisher: 'Star Publishers', subjectId: subject._id, standard: String(cls.standard),
    chapters: [{ no: 1, title: 'Rational Numbers', topics: ['fractions', 'decimals'] }, { no: 2, title: 'Squares and Square Roots' }],
  } })).d.book;
  await api(`/curriculum/books/${book._id}/activate`, { token: tok, method: 'POST' });
  await api('/curriculum/coverage', { token: tok, method: 'PUT', body: { classId: cls._id, subjectId: subject._id, textbookId: book._id, chapterNo: 1, status: 'taught' } });
  ok(!!book._id, `set up a Star book for class ${cls.standard} ${subject.name}, chapter 1 marked taught`);

  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1450, height: 1000 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '/login');
  await pg.fill('input[name="schoolCode"], input[placeholder*="code" i]', 'DEMO01').catch(() => {});
  await pg.fill('input[type="email"]', 'admin@demo.school');
  await pg.fill('input[type="password"]', 'Demo@1234');
  await Promise.all([pg.waitForResponse(/\/api\/auth\/login/), pg.click('button[type="submit"]')]);
  await pg.waitForURL(/\/admin/, { timeout: 20000 });

  /* the question form can name a book and chapter */
  await pg.goto(BASE + '/admin/dashboard#/assessments');
  await pg.waitForTimeout(4500);
  await pg.locator('button', { hasText: /^\s*Question bank\s*$/ }).first().click();
  await pg.waitForTimeout(2500);
  let text = await pg.evaluate(() => document.body.innerText);
  ok(/Any book/i.test(text), 'the question list has a filter for the book');

  await pg.locator('button', { hasText: /New question/i }).first().click();
  await pg.waitForTimeout(1800);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Needed for this question to reach a term paper/i.test(text), 'the new-question form asks for the book, and says why');
  ok(/a term paper draws only from the chapters a class has been taught/i.test(text), 'and warns when no book is set');

  // inside the dialog the selects run Type, Subject, Book, Chapter
  const dlg = pg.locator('[role="dialog"]').first();
  const sels = (await dlg.count()) ? dlg.locator('select') : pg.locator('select');
  await sels.nth(1).selectOption({ label: subject.name });
  await pg.waitForTimeout(700);
  const bookSel = sels.nth(2);
  const bookOpts = await bookSel.evaluate((el) => [...el.options].map((o) => o.text));
  ok(bookOpts.some((o) => /Star \(12\)/.test(o)), `the book list offers the Star book (${bookOpts.filter((o) => o !== 'Not from a book').join(' / ')})`);
  ok(bookOpts.some((o) => /class \d/.test(o)), 'with the class it is for in the label');
  await bookSel.selectOption({ label: bookOpts.find((o) => /Star \(12\)/.test(o)) });
  await pg.waitForTimeout(700);
  const chSel = sels.nth(3);
  const chOpts = await chSel.evaluate((el) => [...el.options].map((o) => o.text));
  ok(chOpts.some((o) => /1\. Rational Numbers/.test(o)), `and choosing it lists that book's chapters (${chOpts.slice(1).join(' / ')})`);
  await chSel.selectOption({ label: chOpts.find((o) => /^1\./.test(o)) });
  await pg.waitForTimeout(500);

  await pg.locator('textarea').first().fill('What is 2 + 2?');
  const choices = pg.locator('input[aria-label="Choice 1"], input[aria-label="Choice 2"]');
  await choices.nth(0).fill('3'); await choices.nth(1).fill('4');
  await pg.locator('input[aria-label="Choice 2 is correct"]').check();
  const [saveRes] = await Promise.all([
    pg.waitForResponse((r) => r.url().includes('/assess/bank') && r.request().method() === 'POST', { timeout: 20000 }).catch(() => null),
    pg.locator('button', { hasText: /^\s*Save\s*$/ }).first().click(),
  ]);
  ok(saveRes && saveRes.status() === 201, `the question saves -> ${saveRes ? saveRes.status() : 'no request'}`);
  await pg.waitForTimeout(3000);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Book and chapter/i.test(text), 'the question list has a Book and chapter column');
  ok(/Star \(12\)/.test(text) && /Chapter 1/.test(text), 'and the list shows which book and chapter the question belongs to');
  ok(/Draft/.test(text), 'it starts as a draft');
  await pg.screenshot({ path: '/tmp/qbank.png' });

  /* an empty paper now says why */
  const beforeActive = await api('/curriculum/papers/draft', { token: tok, method: 'POST', body: { classId: cls._id, subjectId: subject._id, textbookId: book._id, chapters: [1], totalMarks: 20 } });
  ok(beforeActive.d.empty === true, 'drafting a paper now still finds nothing, because the question is a draft');
  ok(/draft/i.test(beforeActive.d.note || ''), `and the paper says so: "${String(beforeActive.d.note).slice(0, 90)}…"`);

  /* make it active in the UI */
  await pg.locator('button', { hasText: /What is 2 \+ 2\?/ }).first().click();
  await pg.waitForTimeout(2000);
  await pg.locator('button', { hasText: /Make active/i }).first().click();
  await pg.waitForTimeout(3000);
  text = await pg.evaluate(() => document.body.innerText);
  ok(/Active/.test(text), 'the question can be made active from its own page');

  /* and now the paper has something on it */
  const after = await api('/curriculum/papers/draft', { token: tok, method: 'POST', body: { classId: cls._id, subjectId: subject._id, textbookId: book._id, chapters: [1], totalMarks: 20 } });
  ok(after.status === 201 && !after.d.empty, 'the paper is no longer empty');
  ok(after.d.paper.questionCount > 0 && after.d.paper.totalMarks > 0, `it carries ${after.d.paper.questionCount} question worth ${after.d.paper.totalMarks} marks`);

  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await browser.close();
  console.log(`\n${pass}/${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
})();
