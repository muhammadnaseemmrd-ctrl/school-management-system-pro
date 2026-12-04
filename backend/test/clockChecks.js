// What "today" means (E07/E11 crosswalk): one answer, the school's own day.
//
// The server runs on UTC; a school does not. For a school at UTC+5 every evening from
// 19:00 local, a UTC "today" is still yesterday — so today's staff attendance was refused
// as "a future day", today's cover was refused as a past date, and a roll call that had
// been taken showed as never taken. These checks hold the two sides together.
const fs = require('fs'); const path = require('path');

module.exports = async ({ call, expect, log, tokens }) => {
  const School = require('../models/School');
  const SD = require('../utils/schoolDay');
  const { nowInTz } = require('../utils/time');
  const H = require('../utils/hr');
  console.log('\n— what "today" means —');

  const school = await School.findOne({ code: 'DEMO01' }); const sid = String(school._id);
  const A = tokens.admin; const T = tokens.teacher;

  // ── the helper itself ──
  const day = await SD.today(sid);
  log(/^\d{4}-\d{2}-\d{2}$/.test(day), 'the school day is a plain YYYY-MM-DD key');
  const tz = school.timezone || process.env.DEFAULT_TIMEZONE || 'UTC';
  log(day === nowInTz(tz).dateKey, "it is the day in the school's own timezone");
  log(await SD.today(sid) === day, 'asking twice gives the same day (the timezone is cached)');
  log(/^\d{4}-\d{2}-\d{2}$/.test(await SD.today(null)), 'no school still yields a day rather than throwing');
  log(await SD.dayOf(sid, new Date('2020-06-15T12:00:00Z')) === nowInTz(tz, new Date('2020-06-15T12:00:00Z')).dateKey, 'a past instant maps to its school day');
  log(Number.isInteger(await SD.minutesNow(sid)), 'minutes since local midnight is a number');
  SD.forget(sid); log(await SD.today(sid) === day, 'the cache can be dropped and the answer is unchanged');

  // ── Teacher Today and the helper agree ──
  const td = (await expect('Teacher Today', call('GET', '/teacher-today', T))).data;
  log(td.date === day, 'Teacher Today reports the school day, not the server day');
  const pack = (await expect('the offline pack', call('GET', '/teacher-today/pack', T))).data;
  log(pack.date === day, 'the offline pack carries the same day');

  // ── the rules that used to read the server's day ──
  // Staff attendance for the school's today must be accepted, not refused as the future.
  const Employee = require('../models/Employee');
  const emp = await Employee.findOne({ schoolId: sid, status: 'Active' });
  if (emp) {
    const r = await call('POST', '/hr/attendance', A, { employeeId: String(emp._id), date: day, status: 'Present' });
    log(r.status !== 422 || !/future/i.test(r.data?.message || ''), "today's staff attendance is not refused as a future day");
    const far = await call('POST', '/hr/attendance', A, { employeeId: String(emp._id), date: H.addDays(day, 2), status: 'Present' });
    log(far.status === 422 && /future/i.test(far.data?.message || ''), 'a day that really is ahead is still refused');
  } else log(true, 'no active employee to mark (skipped)');

  // Cover and swaps on the school's today must still be assignable.
  const cov = await call('POST', '/timetable-ops/cover', A, { date: day });
  log(!(cov.status === 400 && /today or a later date/i.test(cov.data?.message || '')), "today is not refused as a past date when asking for cover");
  const past = await call('POST', '/timetable-ops/cover', A, { date: H.addDays(day, -2) });
  log(past.status === 400 && /today or a later date/i.test(past.data?.message || ''), 'a day that really has passed is still refused');

  // ── the drift guard: no production handler may derive "today" from the server clock ──
  const root = path.join(__dirname, '..');
  const skip = new Set(['node_modules', 'test', '.git', 'uploads']);
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f); else if (e.name.endsWith('.js')) files.push(f);
    }
  })(root);

  // These may read the server's day: a download filename, a sitemap stamp, a rotating code
  // whose two sides must agree, and the UTC helper itself.
  const allowed = [
    'utils/hr.js', 'utils/backup.js', 'controllers/dataioController.js', 'controllers/seoController.js',
    'controllers/themeController.js', 'utils/assess/engine.js', 'controllers/assessQuizController.js',
    'utils/advancement/service.js', 'utils/schoolDay.js',
  ];
  const offenders = [];
  for (const f of files) {
    const rel = path.relative(root, f).replace(/\\/g, '/');
    if (allowed.includes(rel)) continue;
    const src = fs.readFileSync(f, 'utf8');
    if (/new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/.test(src)) offenders.push(`${rel}: a server-day key`);
    if (/H\.todayStr\(\)/.test(src)) offenders.push(`${rel}: H.todayStr()`);
  }
  log(offenders.length === 0, `no handler derives "today" from the server clock${offenders.length ? ' — ' + offenders.join('; ') : ''}`);

  // And the UTC helper is labelled, so the next person reaches for the school one.
  log(/UTC/.test(fs.readFileSync(path.join(root, 'utils/hr.js'), 'utf8').split('\n').find((l) => l.includes('const todayStr')) || ''), 'the UTC helper says it is UTC');
};
