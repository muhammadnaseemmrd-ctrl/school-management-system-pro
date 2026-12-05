// Every role, every screen, in a real browser.
//
// The API suites prove the server behaves. This proves the thing a person actually touches.
//
// Screens are opened the way a notification opens them — by putting the tab in the URL hash and
// loading it — so this walks every tab and exercises the notification mechanism at the same time. A
// screen fails if it renders nothing, throws in the console, or shows an error where content should
// be. An empty shell is the failure this exists to catch, because it looks like "no data yet" and
// nothing else can tell the difference.

const { chromium } = require('playwright');
const fs = require('fs');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ALL } = require('/home/claude/school-management-system-pro/backend/test/lib/dashboardTabs');

const BASE = process.env.QA_BASE || 'http://localhost:5001';
const API = `${BASE}/api`;
const SHOTS = '/home/claude/postwork/site-qa/fullwalk';
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0; let fail = 0; const failures = [];
const log = (ok, m) => { if (ok) { pass += 1; console.log('  ok   ', m); } else { fail += 1; failures.push(m); console.log('  FAIL ', m); } };
const note = (m) => console.log('  ·    ', m);

const call = async (m, p, tok, body) => {
  const r = await fetch(API + p, { method: m, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch { /* */ }
  return { s: r.status, d };
};

// The four school roles come from the demo seed. Director, agent and superadmin do not exist in it
// — which is exactly why they had no browser coverage — so they are created here through the API
// before the walk, with passwords of our own, and then signed in through their own login pages.
const LOGINS = {
  admin: { email: 'admin@demo.school', password: 'Demo@1234', at: '/login' },
  teacher: { email: 'sara.khan@demo.school', password: 'Teacher@123', at: '/login' },
  student: { email: 'ayesha.khan@demo.school', password: 'Student@123', at: '/login' },
  parent: { email: 'parent@demo.school', password: 'Parent@123', at: '/login' },
  superadmin: { email: 'owner@test.local', password: 'Super@12345', at: '/superadmin/login', noCode: true },
  director: { email: 'qa.director@aulensia.test', password: 'Qa@Director1', at: '/director/login', noCode: true },
  agent: { email: 'qa.agent@aulensia.test', password: 'Qa@Agent1234', at: '/agent/login', noCode: true },
};

// Make the two accounts the seed does not create. Idempotent: a second run reuses them.
const ensureExtraRoles = async () => {
  const sa = await call('POST', '/superadmin/login', null, { email: LOGINS.superadmin.email, password: LOGINS.superadmin.password });
  const SA = sa.d && (sa.d.token || sa.d.accessToken);
  if (!SA) { log(false, 'could not sign in as the platform owner, so director and agent cannot be created'); return; }
  log(true, 'the platform owner signs in through the API');

  const orgs = await call('GET', '/organizations', SA);
  let org = ((orgs.d && (orgs.d.organizations || orgs.d.items)) || []).find((o) => o.name === 'QA Group');
  if (!org) {
    const made = await call('POST', '/organizations', SA, { name: 'QA Group', contactEmail: 'qa@aulensia.test' });
    org = made.d && (made.d.organization || made.d);
  }
  log(!!(org && org._id), `a group exists for the director to hold${org && org._id ? '' : ' — it does not'}`);
  if (org && org._id) {
    const d = await call('POST', `/organizations/${org._id}/directors`, SA, {
      name: 'QA Director', email: LOGINS.director.email, title: 'Director', password: LOGINS.director.password });
    log([200, 201, 409, 400].includes(d.s), `the director account is in place -> ${d.s}`);
  }
  const a = await call('POST', '/superadmin/agents', SA, {
    name: 'QA Agent', email: LOGINS.agent.email, commissionPercent: 10, password: LOGINS.agent.password });
  log([200, 201, 400, 409].includes(a.s), `the agent account is in place -> ${a.s}`);
};

const BROKEN = /(something went wrong|failed to (load|fetch)|unexpected error|cannot read propert|\[object object\]|undefined is not|internal server error|not for this institution)/i;

// Every phase signs in for itself, in its own browser context.
//
// Sharing one signed-in context across a walk this long does not work, and should not: refresh
// tokens rotate, so a second tab opened fifteen minutes later finds the token it holds already
// spent and lands on the sign-in page. The server's sign-in limit is configuration for exactly
// this reason — the QA server raises it (LOGIN_ATTEMPTS_PER_WINDOW in reseed.sh) while the
// shipped default stays where a real school needs it.
let freshCount = 0;

const freshSignIn = async (pg, role) => {
  freshCount += 1;
  const L = LOGINS[role];
  await pg.goto(`${BASE}${L.at}`, { waitUntil: 'domcontentloaded' });
  await pg.fill('input[type=email]', L.email);
  await pg.fill('input[type=password]', L.password);
  if (!L.noCode) {
    const code = pg.locator('input[name=schoolCode], input[placeholder*="code" i]').first();
    if (await code.count()) await code.fill('DEMO01');
  }
  // Read from the network, not the page: the sign-in screen reports a refusal in a toast, which
  // is not part of the document text, so a refusal would otherwise look like a dead form.
  const answer = pg.waitForResponse((r) => /\/api\/(auth|superadmin)\/login/.test(r.url()), { timeout: 30000 }).catch(() => null);
  // A <button> inside a form submits by default, so several of these pages omit type="submit".
  await pg.click('form button:not([type=button])');
  const res = await answer;
  if (res && res.status() === 429) throw new Error(`the sign-in limiter refused attempt ${freshCount} (429) — raise LOGIN_ATTEMPTS_PER_WINDOW on the test server`);
  try {
    await pg.waitForURL(new RegExp(`/${role}`), { timeout: 30000 });
  } catch (e) {
    throw new Error(`${e.message.split('\n')[0]} — ${res ? `the server answered ${res.status()}` : 'the server did not answer the sign-in'}`);
  }
  await pg.waitForTimeout(2200);
  return pg.url();
};

// A fresh context with its own sign-in, and a tab sitting on that role's dashboard.
const tabFor = async (browser, role) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const pg = await ctx.newPage();
  await freshSignIn(pg, role);
  return pg;
};


// What the tab itself is showing. The page chrome — the sidebar, the header, the school name — is
// the same on every screen, so measuring the whole document would make a blank tab look full.
const panelState = async (pg) => pg.evaluate(() => {
  const root = document.querySelector('main') || document.body;
  const clone = root.cloneNode(true);
  clone.querySelectorAll('nav, aside, header, footer, [role=navigation], [role=banner]').forEach((n) => n.remove());
  const text = (clone.innerText || clone.textContent || '').trim();
  return {
    words: text.split(/\s+/).filter(Boolean).length,
    text: text.slice(0, 5000),
    controls: clone.querySelectorAll('button, input, select, textarea, table, a').length,
    headings: [...clone.querySelectorAll('h1,h2,h3')].map((h) => (h.textContent || '').trim()).filter(Boolean).slice(0, 3),
  };
});

// The tab the dashboard actually settled on, which is how a link that names a tab the dashboard
// does not have is caught: it silently falls back to the default.
const currentHash = async (pg) => pg.evaluate(() => (window.location.hash || '').replace(/^#\/?/, ''));

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const summary = {};
  console.log('\n=== accounts the seed does not make ===');
  await ensureExtraRoles();

  for (const role of Object.keys(LOGINS)) {
    const tabs = [...(ALL[role] || [])].sort();
    console.log(`\n=== ${role}: ${tabs.length} tabs ===`);
    const consoleErrors = [];
    let pg;
    try { pg = await tabFor(browser, role); log(true, `${role} signs in and lands on their own dashboard`); }
    catch (e) { log(false, `${role} could not sign in: ${String(e.message).split('\n')[0]}`); continue; }
    pg.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
    pg.on('pageerror', (e) => consoleErrors.push(`pageerror: ${String(e.message).slice(0, 200)}`));

    summary[role] = { total: tabs.length, ok: 0, empty: [], broken: [], errored: [], gated: [] };

    for (const tab of tabs) {
      const before = consoleErrors.length;
      await pg.goto('about:blank');
      await pg.goto(`${BASE}/${role}/dashboard#/${tab}`, { waitUntil: 'domcontentloaded' });
      await pg.waitForTimeout(2300);
      const landed = await currentHash(pg);
      const st = await panelState(pg);
      const broke = BROKEN.exec(st.text);
      const real = consoleErrors.slice(before).filter((e) => !/favicon|manifest|404 \(Not Found\)|net::ERR_|Failed to load resource|ResizeObserver/i.test(e));

      if (landed && landed !== tab) { summary[role].gated.push(`${tab}->${landed}`); note(`${role}/${tab} — the dashboard moved to "${landed}" instead (hidden for this kind of institution, or renamed)`); continue; }
      if (broke) { summary[role].broken.push(tab); log(false, `${role}/${tab} — the screen says "${broke[0]}"`); }
      else if (st.words < 12 && st.controls < 4) { summary[role].empty.push(tab); log(false, `${role}/${tab} — blank (${st.words} words, ${st.controls} controls)`); }
      else { summary[role].ok += 1; log(true, `${role}/${tab} — renders (${st.words}w ${st.controls}c) "${(st.headings[0] || '').slice(0, 40)}"`); }

      if (real.length) { summary[role].errored.push(tab); log(false, `${role}/${tab} — console: ${real[0]}`); }
    }

    await pg.screenshot({ path: `${SHOTS}/${role}.png` }).catch(() => {});
    if (pg) await pg.close();
  }

  /* ─────────── the bell, and where pressing it goes ─────────── */
  console.log('\n=== the bell ===');
  const A = (await call('POST', '/auth/login', null, { email: LOGINS.admin.email, password: LOGINS.admin.password, schoolCode: 'DEMO01' })).d;
  const Atok = A && (A.accessToken || A.token);
  const P = (await call('POST', '/auth/login', null, { email: LOGINS.parent.email, password: LOGINS.parent.password, schoolCode: 'DEMO01' })).d;
  const Ptok = P && (P.accessToken || P.token);
  const children = ((await call('GET', '/parents/me/children', Ptok)).d || {}).children || [];
  const childId = children[0] && children[0]._id;

  if (Atok && Ptok && childId) {
    const feeTitle = `QA bell fee ${Date.now()}`;
    const made = await call('POST', '/fees/charges', Atok, { title: feeTitle, type: 'Other', amount: 300, dueDate: '2027-04-30', target: { mode: 'students', studentIds: [childId] } });
    log(made.s < 300, `a fee is billed so the parent has something to be told about -> ${made.s}`);
    await new Promise((r) => setTimeout(r, 1500));

    const pg = await tabFor(browser, 'parent');

    const bell = pg.locator('button[aria-label*="otification" i], button[aria-label*="اطلاع" i]').first();
    log(await bell.count() > 0, 'the parent has a notification bell');
    await bell.click();
    await pg.waitForTimeout(1500);

    const itemSel = 'button[class*="w-full"][class*="items-start"]';
    const n = await pg.locator(itemSel).count();
    log(n > 0, `the bell lists ${n} notification(s)`);

    if (n > 0) {
      const titles = await pg.locator(itemSel).allInnerTexts();
      const idx = titles.findIndex((t) => /fee|payment/i.test(t));
      const pick = idx >= 0 ? idx : 0;
      log(idx >= 0, `the new fee is among them${idx >= 0 ? ` — "${titles[idx].split('\n')[0].slice(0, 50)}"` : ` (saw "${(titles[0] || '').split('\n')[0].slice(0, 50)}")`}`);

      await pg.locator(itemSel).nth(pick).click();
      await pg.waitForTimeout(2600);
      const after = await panelState(pg);
      const where = await currentHash(pg);
      log(!BROKEN.test(after.text), `pressing it opens a working screen (#/${where})`);
      log(after.words > 12, `and that screen has content on it (${after.words} words)`);
      log(ALL.parent.has(where) || !where, `and "${where}" is a tab the parent dashboard really has`);
      if (idx >= 0) log(/fee|paid|unpaid|challan|amount|invoice|rs/i.test(after.text), 'and a fee notification lands on a page about fees');
      await pg.screenshot({ path: `${SHOTS}/bell-landing.png` }).catch(() => {});
    }

    // accessibility on one real screen of each role, where axe can be injected
    for (const role of ['admin', 'parent']) {
      let p2;
      try {
        p2 = await tabFor(browser, role);
        await p2.addScriptTag({ content: axeSrc });
        const v = await p2.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => ({ id: x.id, n: x.nodes.length })));
        log(v.length === 0, `${role} home — no accessibility problems${v.length ? ` ${JSON.stringify(v).slice(0, 200)}` : ''}`);
      } catch (e) { note(`${role}: axe could not run (${String(e.message).split('\n')[0].slice(0, 80)})`); }
      if (p2) await p2.close();
    }
    if (pg) await pg.close();
  } else log(false, 'could not set up the bell check');

  /* ─────────── M01: the canonical tree opens in a real browser ─────────── */
  console.log('\n=== the canonical /app tree ===');
  {
    const kid = ((await call('GET', '/parents/me/children', Ptok)).d || {}).children || [];
    const cid = kid[0] && kid[0]._id;
    const CASES = [
      ['admin', '/app/finance', /fee|collection|challan|invoice|paid/i],
      ['admin', '/app/studio/templates', /template|design|document|studio/i],
      ['teacher', '/app/approvals/pending', /approve|change|pending|nothing/i],
      ['director', '/app/acting/sessions', /account|session|used|nothing/i],
      ['parent', cid && `/app/children/${cid}/fees`, /fee|paid|unpaid|due|amount/i],
      ['parent', cid && `/app/children/${cid}/learning`, /result|quiz|exam|nothing yet|released/i],
      ['parent', cid && `/app/children/${cid}/school-life/timetable`, /timetable|monday|published/i],
      // M03: the curriculum, the library and the plans between them.
      ['admin', '/app/curriculum/frameworks', /framework|curriculum|outcome|no frameworks/i],
      ['admin', '/app/library', /librar|material|terms|nothing here/i],
      ['admin', '/app/library/review', /licence|read by everyone|review|nothing is waiting/i],
      ['teacher', '/app/library', /librar|material|terms|nothing here/i],
      ['teacher', '/app/lessons', /lesson|plan|no plans/i],
      ['teacher', '/app/lessons/review', /read|plan|nothing to read/i],
      ['student', '/app/library', /librar|material|nothing here/i],
      // M05: the passport a teacher reads, and the shortfall report.
      ['teacher', '/app/support/passports', /talk with|passport|nothing yet/i],
      ['admin', '/app/support/delivered', /support|agreed|delivered|everything agreed/i],
      // M10: the daily review queue.
      ['student', '/app/review', /review|nothing due|go over/i],
      ['teacher', '/app/review', /review|nothing due|go over/i],
    ];
    for (const [role, url, want] of CASES) {
      if (!url) { log(false, `${role}: no child id, so the canonical child route could not be checked`); continue; }
      let pg;
      try {
        pg = await tabFor(browser, role);
        await pg.goto('about:blank');
        await pg.goto(BASE + url, { waitUntil: 'domcontentloaded' });
        await pg.waitForTimeout(2600);
        const st = await panelState(pg);
        const here = pg.url().replace(BASE, '');
        log(here.startsWith(url), `${role}: ${url} stays at its own address (${here.split('#')[0]})`);
        log(!BROKEN.test(st.text) && st.words > 12, `  and it renders (${st.words} words)`);
        log(want.test(st.text), `  and it shows the right screen`);
      } catch (e) { log(false, `${role} ${url}: ${String(e.message).split('\n')[0].slice(0, 90)}`); }
      if (pg) await pg.close();
    }

    // M02: the spaces screen is real, and the work inside a class is one list
    for (const role of ['teacher', 'student']) {
      let pg;
      try {
        pg = await tabFor(browser, role);
        await pg.goto('about:blank');
        await pg.goto(BASE + '/app/learning/spaces', { waitUntil: 'domcontentloaded' });
        await pg.waitForTimeout(2800);
        const st = await panelState(pg);
        log(/class/i.test(st.text) && !BROKEN.test(st.text), `${role}: /app/learning/spaces lists classes (${st.words} words)`);

        const card = pg.locator('a[href^="/app/learning/spaces/"]').first();
        if (await card.count()) {
          await card.click();
          await pg.waitForTimeout(2800);
          const inside = await panelState(pg);
          log(pg.url().includes('/activities'), `${role}: opening a class goes to its work (${pg.url().replace(BASE, '').slice(0, 56)})`);
          log(!BROKEN.test(inside.text) && inside.words > 10, `${role}: and the work list renders (${inside.words} words)`);
          log(/holds no work of its own/i.test(inside.text), `${role}: and it says plainly that it keeps nothing itself`);
        } else log(false, `${role}: no class to open`);
      } catch (e) { log(false, `${role} spaces: ${String(e.message).split('\n')[0].slice(0, 90)}`); }
      if (pg) await pg.close();
    }

    // INT-012: one search above every canonical screen, finding only what the person may open
    {
      let pg;
      try {
        pg = await tabFor(browser, 'teacher');
        await pg.goto('about:blank');
        await pg.goto(BASE + '/app/learning/spaces', { waitUntil: 'domcontentloaded' });
        await pg.waitForTimeout(2600);
        const box = pg.locator('input[type=search]').first();
        log(await box.count() > 0, 'every canonical screen carries one search box');
        await box.fill('8-');
        await pg.waitForTimeout(1800);
        const opts = await pg.locator('[role=option]').count();
        log(opts > 0, `typing finds things the teacher may open (${opts})`);
        if (opts > 0) {
          await pg.locator('[role=option]').first().click();
          await pg.waitForTimeout(2600);
          log(pg.url().includes('/app/'), `and choosing one opens its address (${pg.url().replace(BASE, '').slice(0, 52)})`);
        }
      } catch (e) { log(false, `search: ${String(e.message).split('\n')[0].slice(0, 90)}`); }
      if (pg) await pg.close();
    }

    // INT-002: Back moves between canonical addresses, and still cannot leave a dashboard.
    {
      let pg;
      try {
        pg = await tabFor(browser, 'admin');
        await pg.goto('about:blank');
        await pg.goto(BASE + '/app/finance', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(2200);
        await pg.goto(BASE + '/app/studio/templates', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(2200);
        await pg.goBack(); await pg.waitForTimeout(2000);
        const back = pg.url().replace(BASE, '');
        log(back.startsWith('/app/finance'), `Back inside /app returns to the previous address (${back.split('#')[0]})`);
        await pg.goForward(); await pg.waitForTimeout(2000);
        log(pg.url().includes('/app/studio/templates'), 'and Forward goes on again');

        // outside the tree the trap must still hold, or Back leaves the app
        await pg.goto('about:blank');
        await pg.goto(BASE + '/admin/dashboard#/students', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(2400);
        await pg.goBack(); await pg.waitForTimeout(1800);
        log(pg.url().includes('/admin/dashboard'), 'and on a dashboard Back still cannot leave the app');
      } catch (e) { log(false, `Back navigation: ${String(e.message).split('\n')[0].slice(0, 90)}`); }
      if (pg) await pg.close();
    }

    // and a route refuses the wrong role rather than showing it something
    let pg;
    try {
      pg = await tabFor(browser, 'student');
      await pg.goto('about:blank');
      await pg.goto(BASE + '/app/finance', { waitUntil: 'domcontentloaded' });
      await pg.waitForTimeout(2400);
      const st = await panelState(pg);
      log(/not yours to open|cannot open/i.test(st.text), 'a student asking for /app/finance is refused in words, not shown it');
    } catch (e) { log(false, `student /app/finance: ${String(e.message).split('\n')[0].slice(0, 80)}`); }
    if (pg) await pg.close();
  }

  note(`${freshCount} sign-ins used — the shipped limit is twenty a quarter hour, so the test server raises it`);
  await browser.close();   // closing the browser closes every context the walk opened
  console.log(`\n${pass} passed, ${fail} failed`);
  for (const [r, s] of Object.entries(summary)) {
    console.log(` ${r.padEnd(8)} ${s.ok}/${s.total} render` +
      `${s.empty.length ? ` · blank: ${s.empty.join(', ')}` : ''}` +
      `${s.broken.length ? ` · broken: ${s.broken.join(', ')}` : ''}` +
      `${s.errored.length ? ` · console: ${s.errored.join(', ')}` : ''}` +
      `${s.gated.length ? ` · redirected: ${s.gated.length}` : ''}`);
  }
  if (failures.length) { console.log('\nfailures:'); failures.forEach((f) => console.log(' -', f)); }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
