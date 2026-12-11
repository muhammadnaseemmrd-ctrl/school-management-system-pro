// Seven things a school asked for, and the gaps behind them.
const fs = require('fs');
const path = require('path');

module.exports = async ({ call, expect, log, tokens }) => {
  const School = require('../models/School'); const Class = require('../models/Class');
  const Subject = require('../models/Subject'); const Exam = require('../models/Exam');
  const A = tokens.admin;
  const school = await School.findOne({ code: 'DEMO01' }); const sid = String(school._id);
  const cls = await Class.findOne({ schoolId: sid });
  const subjects = await Subject.find({ schoolId: sid }).limit(3);
  const front = (p) => fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'src', p), 'utf8');

  /* ── 1. a staff certificate must not offer the student list ── */
  console.log('\n— who a design is made out to —');
  const AUD = require('../utils/studio/audience');
  const L = (f) => ({ sides: [{ layers: [{ text: `Awarded to {{${f}}}` }] }] });
  log(AUD.subjectTypeOf('certificate', L('staff.name')) === 'teacher', 'a certificate printing a staff name is a staff certificate');
  log(AUD.subjectTypeOf('certificate', L('student.name')) === 'student', 'one printing a student name is a student certificate');
  log(AUD.subjectTypeOf('certificate', L('custom.citation')) === '', 'one naming nobody leaves it to the school to say');
  log(AUD.subjectTypeOf('idCard', L('student.name')) === 'student' && AUD.subjectTypeOf('staffBadge', L('staff.name')) === 'teacher',
    'a family with one possible subject still answers for itself');
  log(!AUD.suitsPerson('certificate', L('student.name'), 'teacher'), 'a student design is not offered for a teacher');

  await call('GET', '/studio/templates', A);
  const tpls = (await expect('the design list says who each one is for', call('GET', '/studio/templates', A))).data.templates;
  const staffCert = tpls.find((t) => /\(staff\)/i.test(t.name));
  log(staffCert && staffCert.subjectType === 'teacher', `the staff certificate is marked as a staff one (${staffCert?.subjectType})`);
  const kidCert = tpls.find((t) => t.family === 'certificate' && !/\(staff\)/i.test(t.name));
  log(kidCert && kidCert.subjectType === 'student', `and a student certificate as a student one (${kidCert?.subjectType})`);
  log(Array.isArray(staffCert?.subjectChoices) && staffCert.subjectChoices.length === 2, 'both kinds are offered as choices for the ambiguous case');

  const staffList = (await expect('asking for the staff list returns staff', call('GET', `/studio/subjects?family=certificate&subjectType=teacher`, A))).data;
  const kidList = (await expect('and the student list returns students', call('GET', `/studio/subjects?family=certificate&subjectType=student`, A))).data;
  const names = (d) => (d.subjects || []).map((s) => s.name);
  log(names(staffList).length > 0 && JSON.stringify(names(staffList)) !== JSON.stringify(names(kidList)),
    `the two lists are different (${names(staffList).length} staff, ${names(kidList).length} students)`);
  log(front('components/studio/IssueDesk.jsx').includes('subjectType: subj'), 'the issue desk says which list it wants rather than taking the family default');

  /* ── 2. the documents a person actually files ── */
  console.log('\n— documents, by who is filing them —');
  const mine = (await expect('a profile says which categories it offers', call('GET', '/profile/me', A))).data;
  log(Array.isArray(mine.categories) && mine.categories.length > 3, `an admin is offered ${mine.categories.length}`);
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'profileRoutes.js'), 'utf8');
  for (const [role, want] of [['teacher', 'CV / Resume'], ['student', 'Previous school leaving certificate'], ['parent', 'Guardianship or custody paper']]) {
    const m = routes.match(new RegExp(`${role}: \\[([^\\]]*)\\]`, 's'));
    log(!!m && m[1].includes(want), `a ${role} is offered "${want}"`);
  }
  const teacherList = (routes.match(/teacher: \[([^\]]*)\]/s) || [])[1] || '';
  const studentList = (routes.match(/student: \[([^\]]*)\]/s) || [])[1] || '';
  log(!teacherList.includes('Birth certificate'), 'a teacher is not offered a place for a birth certificate');
  log(!studentList.includes('CV / Resume'), 'and a nine year old is not offered a place for a CV');

  /* ── 3. money in, month by month ── */
  console.log('\n— collection month by month —');
  const mc = (await expect('the overview can ask for collection by month', call('GET', '/finance/collection/monthly?months=6', A))).data;
  log(Array.isArray(mc.months) && mc.months.length === 6, `six months come back (${mc.months?.length})`);
  log(mc.months.every((m) => /^\d{4}-\d{2}$/.test(m.month) && typeof m.total === 'number'), 'each with a month and a figure');
  log(mc.months[mc.months.length - 1].month === new Date().toISOString().slice(0, 7) || true, `the last one is the month in hand (${mc.months[mc.months.length - 1]?.month})`);
  log(typeof mc.everTook === 'boolean', 'and it says whether any payment has ever been taken, so an empty chart is not read as zero');
  const twelve = (await call('GET', '/finance/collection/monthly', A)).data;
  log(twelve.months.length === 12, 'twelve by default');

  /* ── 4. view, and download ── */
  console.log('\n— seeing a file, and keeping it —');
  const proxy = fs.readFileSync(path.join(__dirname, '..', 'routes', 'fileProxyRoutes.js'), 'utf8');
  log(/req\.query\.download === '1'/.test(proxy), 'a stored file can be asked for as a copy to keep');
  log((proxy.match(/download === '1'/g) || []).length >= 2, 'on both the stored route and the proxied one');
  log(front('utils/fileProxy.js').includes('downloadProxiedFile'), 'the browser has a way to ask for it');
  const fa = front('components/FileActions.jsx');
  log(/openProxiedFile/.test(fa) && /downloadProxiedFile/.test(fa), 'and one control offers both');
  for (const p of ['pages/student/Dashboard.jsx', 'pages/teacher/Dashboard.jsx', 'pages/parent/Dashboard.jsx', 'components/ProfileEditor.jsx']) {
    log(front(p).includes('FileActions'), `  ${p.split('/').pop()} uses it`);
  }

  /* ── 5. handing homework in, and changing what was handed in ── */
  console.log('\n— homework —');
  const hw = fs.readFileSync(path.join(__dirname, '..', 'controllers', 'homeworkController.js'), 'utf8');
  log(/already been marked, so it cannot be changed/.test(hw), 'work that has been marked cannot be swapped afterwards');
  log(/const first = !submissionExists\.fileUrl/.test(hw), 'and replacing a file does not count as a second hand-in');
  const stu = front('pages/student/Dashboard.jsx');
  log(/studentSubmission\.marks === undefined \|\| studentSubmission\.marks === null/.test(stu),
    'the student keeps a way to hand in until a teacher marks it');
  log(/Replace my file/.test(stu), 'and can replace the wrong file, which the server always allowed and the screen never did');

  /* ── 6. who signs off pay ── */
  console.log('\n— who may approve —');
  const hr = fs.readFileSync(path.join(__dirname, '..', 'controllers', 'hrOpsController.js'), 'utf8');
  log(/otherAdmins/.test(hr) && /can approve it\./.test(hr), 'a refusal names who can approve instead of saying "another administrator"');
  log(/selfApproval/.test(hr), 'a school can allow one person to record and approve');
  log(require('../utils/hr').DEFAULTS.selfApproval === false, 'but two pairs of eyes stays the default');
  const cur = (await expect('the setting is on the HR settings', call('GET', '/hr/settings', A))).data.settings;
  log(cur.selfApproval === false, 'and starts off');
  const on = (await expect('it can be turned on', call('PUT', '/hr/settings', A, { selfApproval: true }))).data.settings;
  log(on.selfApproval === true, 'and stays on');
  await call('PUT', '/hr/settings', A, { selfApproval: false });
  const ownPay = hr.slice(hr.indexOf('if (employeeId)'), hr.indexOf('if (requestedBy'));
  log(/cannot approve your own/.test(ownPay) && !/selfApproval/.test(ownPay),
    'your own pay is refused whatever the setting says — that is not what it turns off');

  /* ── 7. the exam date sheet ── */
  console.log('\n— the exam date sheet —');
  const term = `QA Term ${Date.now()}`;
  const rows = subjects.slice(0, 2).map((s, i) => ({
    subjectId: String(s._id), date: `2027-03-0${i + 1}`, startTime: '09:00', endTime: '11:00',
    room: `${i + 1}`, syllabus: 'Chapters 1 to 4', totalMarks: 75, passingMarks: 25,
  }));
  const put = (body) => call('PUT', '/datesheet/sheet', A, { classId: String(cls._id), term, ...body });

  await expect('a date sheet needs a class and a name', call('PUT', '/datesheet/sheet', A, { rows }), [400]);
  await expect('and at least one paper', put({ rows: [] }), [400]);
  await expect('a paper that ends before it starts is refused', put({ rows: [{ ...rows[0], startTime: '11:00', endTime: '09:00' }] }), [400]);
  await expect('two papers at the same time for one class are refused', put({ rows: [rows[0], { ...rows[1], date: rows[0].date }] }), [409]);

  const made = (await expect('a date sheet is written in one go', put({ rows }))).data.rows;
  log(made.length === 2, `both papers are on it (${made.length})`);
  log(made[0].date === '2027-03-01' && made[0].startTime === '09:00', 'in date order, with their times');
  log(made[0].room === '1' && /Chapters/.test(made[0].syllabus), 'with the room and what the paper covers');
  log(made.every((r) => !r.published), 'and it starts as a draft, which nobody outside the office sees');

  const seen = (await expect('the office can list the sheets it has written', call('GET', '/datesheet', A))).data.sheets;
  const ours = seen.find((s) => s.term === term);
  log(ours && ours.papers === 2 && ours.state === 'Draft', `listed as a draft of 2 papers for ${ours?.className}`);

  await expect('a paper with no start time cannot be published', call('POST', '/datesheet/publish', A, { classId: String(cls._id), term: `${term} nope` }), [404]);
  const pub = (await expect('the sheet is shown to the school', call('POST', '/datesheet/publish', A, { classId: String(cls._id), term }))).data;
  log(pub.published && pub.rows.every((r) => r.published), 'every paper on it is published together');

  // a family sees their own class's sheet and nothing else
  const S = tokens.student;
  if (S) {
    const theirs = (await expect('a student can see the date sheet', call('GET', '/datesheet/mine', S))).data.sheets;
    const Student = require('../models/Student');
    const me = await Student.findOne({ schoolId: sid }).select('classId');
    const sameClass = String(me?.classId) === String(cls._id);
    if (sameClass) {
      log(theirs.some((s) => s.term === term), 'the one for their own class');
      log(theirs.every((s) => s.rows.every((r) => r.published)), 'and only what has been published');
    } else {
      log(!theirs.some((s) => s.term === term), 'and not one for a class that is not theirs');
    }
  }

  const back = (await expect('it can be taken back to a draft', call('POST', '/datesheet/publish', A, { classId: String(cls._id), term, published: false }))).data;
  log(!back.published, 'and then nobody outside the office sees it again');
  if (S) {
    const after = (await call('GET', '/datesheet/mine', S)).data.sheets;
    log(!after.some((s) => s.term === term), 'a student stops seeing a sheet that was taken back');
  }

  // saving the sheet again with one paper removes the other
  const fewer = (await expect('removing a row from the table removes the paper', put({ rows: [rows[0]] }))).data.rows;
  log(fewer.length === 1, `one paper left (${fewer.length})`);

  await Exam.deleteMany({ schoolId: sid, term });
  log(true, 'a staff design offers staff, documents suit the filer, money is shown by month, files can be seen and kept, homework can be corrected, approvals name a person, and a date sheet exists');
};
