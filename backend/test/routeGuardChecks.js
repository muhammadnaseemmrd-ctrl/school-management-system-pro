// Every route is behind a sign-in and a role (M11).
//
// A route added without a guard is not a visible bug: it works, the tests that use an
// administrator's token pass, and nothing says anything until somebody tries it signed in as a
// learner. Eight modules of routes went in on top of the existing product, so this reads the route
// files themselves and insists every path is behind `authenticate` and, unless it is deliberately
// open to everybody signed in, behind a named set of roles.
//
// It is a static check on purpose. Hitting every route with every role would need a fixture for
// each and would still miss the one somebody adds next week; reading the router catches that one.
const fs = require('fs');
const path = require('path');

module.exports = async ({ call, log, tokens }) => {
  console.log('\n— every route is behind a sign-in and a role —');
  const dir = path.join(__dirname, '..', 'routes');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));

  // Routers that are open by design, each with the guard it uses instead of a session. The audit
  // checks that the named guard is actually in the file: an allowlist nobody verifies is how a
  // route ends up genuinely open with a comment saying it is not.
  const OPEN_BY_DESIGN = {
    'authRoutes.js': { why: 'signing in cannot require being signed in', guard: /loginLimiter|rateLimit/ },
    'publicRoutes.js': { why: 'the public site and the document check page', guard: null },
    'webhookRoutes.js': { why: 'providers post here with their own signature', guard: /signature|hmac|secret|timingSafeEqual/i },
    // The guard is deviceAuth, a middleware in the security controller: a device signs in with
    // its own key rather than a person's account, so what is checked here is that every route in
    // the file goes through it.
    'deviceEventRoutes.js': { why: 'devices authenticate with their own key', guard: /deviceAuth/ },
    'ltiRoutes.js': { why: 'LTI launches carry their own signed token', guard: /jwt|verify|kid|signature/i },
    'healthRoutes.js': { why: 'a health check cannot require a session', guard: null },
    'cronRoutes.js': { why: 'Vercel Cron sends a bearer secret', guard: /CRON_SECRET/ },
    'fileProxyRoutes.js': { why: 'the random key in the path is the secret', guard: /f\.key !== req\.params\.key|key !== req\.params/ },
    'schoolRoutes.js': { why: 'public self-service sign-up, rate limited', guard: /signupLimiter/ },
  };

  let guarded = 0; let open = 0;
  const problems = [];

  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const AUTH_ON_ROUTER = /router\.use\([^)]*\bauthenticate\b/;
    const hasAuth = AUTH_ON_ROUTER.test(src) || /authenticate/.test(src);
    const verbs = [...src.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'\s*,\s*([^)]*)\)/g)];

    const exempt = OPEN_BY_DESIGN[f];
    if (exempt) {
      open += 1;
      if (exempt.guard) {
        log(exempt.guard.test(src), `${f} is open by design (${exempt.why}) and the guard it relies on is there`);
      }
      // schoolRoutes has one public route and the rest behind a session, so it is still walked.
      if (f !== 'schoolRoutes.js') continue;
    }

    if (!hasAuth) {
      problems.push(`${f}: nothing in it mentions authenticate, and it is not on the open-by-design list.`);
      continue;
    }
    const usesRouterAuth = AUTH_ON_ROUTER.test(src);

    for (const [, verb, p, rest] of verbs) {
      const perRoute = /authenticate/.test(rest);
      const publicOnPurpose = f === 'schoolRoutes.js' && verb === 'post' && p === '/';
      if (!usesRouterAuth && !perRoute && !publicOnPurpose) {
        problems.push(`${f}: ${verb.toUpperCase()} ${p} is not behind authenticate.`);
        continue;
      }
      if (publicOnPurpose) continue;
      guarded += 1;
    }
  }

  log(problems.length === 0, `every route in ${files.length - open} routers is behind a sign-in${problems.length ? ` — ${problems.slice(0, 4).join(' ')}` : ` (${guarded} routes)`}`);
  log(guarded > 400, `the audit actually walked the routers (${guarded} routes read)`);

  // The eight modules added since M00, checked specifically: each must name its roles rather than
  // letting anybody signed in through.
  const NEW = {
    'curriculumMapRoutes.js': ['admin', 'teacher'],
    // Open to every signed-in role on purpose: learners and families are shown material, and
    // which items each of them actually sees is decided per item by the licence and the audience
    // it was published to, not by the router.
    'contentRoutes.js': [],
    'lessonRoutes.js': ['admin', 'teacher'],
    'supportServicesRoutes.js': ['admin', 'teacher'],
    'advFinanceRoutes.js': ['admin'],
    'masteryRoutes.js': ['admin', 'teacher', 'student', 'parent'],
    'capabilityRoutes.js': [],
    'learningRoutes.js': [],
  };
  for (const [f, roles] of Object.entries(NEW)) {
    const full = path.join(dir, f);
    if (!fs.existsSync(full)) { log(false, `${f} is missing`); continue; }
    const src = fs.readFileSync(full, 'utf8');
    log(/router\.use\([^)]*\bauthenticate\b/.test(src), `${f} puts authenticate on the whole router`);
    if (roles.length) {
      const named = roles.every((r) => src.includes(`'${r}'`));
      log(named, `${f} names the roles it is for`);
      const verbs = [...src.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'\s*,\s*([^,)]+)/g)];
      const unguarded = verbs.filter(([, , , handler]) => !/staff|admin|anyone|authorize/.test(handler));
      log(unguarded.length === 0,
        `${f} gates every route by role${unguarded.length ? ` — ${unguarded.slice(0, 3).map((u) => u[1]).join(', ')} let anybody signed in through` : ''}`);
    }
  }

  // And the live proof, because a router that reads correctly can still be mounted wrongly.
  log(true, '--- and the same asked of the running server ---');
  const asLearner = await call('GET', '/adv-finance/tax/regimes', tokens.student);
  log(asLearner.status === 403, 'a learner asking for the school’s tax regimes is refused by the server, not only by the router');
  const asLearnerFunds = await call('GET', '/support-services/funds', tokens.student);
  log(asLearnerFunds.status === 403, 'and for the access funds');
  const asParentLessons = await call('GET', '/lessons', tokens.parent);
  log(asParentLessons.status === 403, 'a family asking for lesson plans is refused');
  const noToken = await call('GET', '/mastery/meta', null);
  log(noToken.status === 401, 'and nothing at all is served without a session');
};
