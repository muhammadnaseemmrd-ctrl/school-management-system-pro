const { chromium } = require('playwright');
const fs = require('fs');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = 'http://localhost:5001';
const L = {
  admin: ['admin@demo.school', 'Demo@1234', ['overview','students','feesCenter','studio','inclusion','attendance','setup']],
  teacher: ['sara.khan@demo.school', 'Teacher@123', ['home','myClasses','homework','inclusion','bookShelf','pendingChanges']],
  student: ['ayesha.khan@demo.school', 'Student@123', ['dashboard','homework','timetable','fees','support']],
  parent: ['parent@demo.school', 'Parent@123', ['home','fees','attendance','timetable','messages','consent']],
};

// The canonical /app addresses, which are their own screens rather than dashboard tabs. Until
// these were listed here, nothing checked them for accessibility at all.
const CANON = {
  admin: ['/app/curriculum/frameworks', '/app/library', '/app/library/review', '/app/learning/spaces', '/app/support/passports', '/app/support/delivered', '/app/review'],
  teacher: ['/app/library', '/app/lessons', '/app/lessons/review', '/app/learning/spaces', '/app/support/passports', '/app/review'],
  student: ['/app/library', '/app/learning/spaces', '/app/review'],
  parent: [],
};
let pass = 0, fail = 0;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [role, [email, password, tabs]] of Object.entries(L)) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    const pg = await ctx.newPage();
    await pg.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await pg.fill('input[type=email]', email); await pg.fill('input[type=password]', password);
    const c = pg.locator('input[name=schoolCode], input[placeholder*="code" i]').first();
    if (await c.count()) await c.fill('DEMO01');
    await pg.click('button[type=submit]');
    try { await pg.waitForURL(new RegExp('/' + role), { timeout: 30000 }); } catch { console.log(`  FAIL ${role}: could not sign in`); fail++; await ctx.close(); continue; }
    const check = async (url, label) => {
      await pg.goto('about:blank');
      await pg.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' });
      await pg.waitForTimeout(2200);
      // evaluated through the debugger, so the page's content-security-policy does not block it
      await pg.evaluate(axeSrc);
      const v = await pg.evaluate(async () => {
        if (!window.axe) return 'no-axe';
        const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
        return r.violations.map((x) => `${x.id}×${x.nodes.length}` + (x.id === 'color-contrast'
          ? ' [' + x.nodes.slice(0, 3).map((n) => `${(n.target || []).join(' ')} :: ${String(n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 130)}`).join(' | ') + ']'
          : ''));
      });
      if (v === 'no-axe') { console.log(`  ·    ${label}: axe unavailable`); return; }
      if (v.length === 0) { pass++; console.log(`  ok   ${label} — no accessibility problems`); }
      else { fail++; console.log(`  FAIL ${label} — ${v.join(', ')}`); }
    };

    for (const tab of tabs) await check(`/${role}/dashboard#/${tab}`, `${role}/${tab}`);
    for (const url of (CANON[role] || [])) await check(url, `${role}${url}`);
    await ctx.close();
  }
  await b.close();
  console.log(`\naxe: ${pass} clean, ${fail} with problems`);
})();
