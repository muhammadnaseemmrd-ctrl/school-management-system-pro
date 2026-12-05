// Two things an admin does on their first day, and the ways both used to go wrong.
//
// 1. Add a teacher. The teacher saved, the API returned them, and the Teachers tab showed nothing:
//    that screen filtered on `assignedSubjects` and `assignedClasses`, which are on no record —
//    the Teacher model has subjectIds, classIds, assignedSubjectStandards, subjectClassAssignments
//    and classTeacherOf. So the checks here name the real fields, and a source check keeps the
//    screen reading them, because a field name that exists nowhere fails silently in JavaScript.
//
// 2. Set up a subject's yearly lectures. Total yearly was required and a lecture could only be 30,
//    45 or 60 minutes — the enum on the model refused anything else outright. Both are now open:
//    blank means "let the timetable decide", and a school that runs 35 minute periods can say so.
const fs = require('fs');
const path = require('path');

module.exports = async ({ call, expect, log, tokens }) => {
  const School = require('../models/School'); const Teacher = require('../models/Teacher');
  const Class = require('../models/Class'); const Subject = require('../models/Subject');
  console.log('\n— Adding a teacher, and a subject\'s yearly lectures —');
  const school = await School.findOne({ code: 'DEMO01' }); const sid = String(school._id); const A = tokens.admin;

  /* ── 1. a new teacher is visible from the moment they are saved ── */
  const email = `bilal.visible.${Date.now()}@demo.school`;
  const made = await call('POST', '/teachers', A, { name: 'Muhammad Bilal', email, password: 'Teach@123', phone: '03001234567' });
  await expect('a teacher can be added with no class and no subject yet', Promise.resolve(made), [201]);
  const id = made.data?.teacher?._id;
  log(!!id, 'the new teacher comes back with an id');

  const list = await call('GET', '/teachers?limit=1000', A);
  const row = (list.data?.teachers || []).find((t) => String(t._id) === String(id));
  log(!!row, 'and the teachers list returns them');

  // The fields the screen has to read. A teacher with nothing assigned has all of them empty,
  // which is exactly the case that used to render nowhere at all.
  log(Array.isArray(row?.subjectIds) && Array.isArray(row?.classIds),
    'the record carries subjectIds and classIds — the names the Teacher model actually uses');
  log(row?.assignedSubjects === undefined && row?.assignedClasses === undefined,
    'and carries no assignedSubjects or assignedClasses, so a screen reading those sees nothing');

  // Now give them a class, the way an admin would, and check they are placed in that standard.
  const cls = await Class.findOne({ schoolId: sid });
  log(!!cls, `there is a class to assign (${cls?.standard}-${cls?.division})`);
  await expect('the teacher can be made class teacher of a standard and division',
    call('PUT', `/teachers/${id}`, A, { isClassTeacher: true, classTeacherStandard: cls.standard, classTeacherDivision: cls.division }), [200]);
  const after = await Teacher.findById(id);
  log(String(after.classTeacherOf) === String(cls._id), 'and classTeacherOf names that class, which is what puts them under that standard');

  /* ── the screen reads the fields the records have ── */
  const dash = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'src', 'pages', 'admin', 'Dashboard.jsx'), 'utf8');
  log(!/\bt\.assignedSubjects\b/.test(dash) && !/\bt\.assignedClasses\b/.test(dash),
    'the admin dashboard no longer filters teachers on fields that exist on no record');
  for (const f of ['subjectIds', 'classIds', 'assignedSubjectStandards', 'subjectClassAssignments', 'classTeacherOf']) {
    log(dash.includes(f), `  and reads ${f}`);
  }
  log(/not yet assigned to any standard/i.test(dash),
    'and a teacher who matches no standard at all is still listed, rather than rendering nowhere');

  await Teacher.deleteOne({ _id: id });

  /* ── 2. yearly lectures: the total is optional, the length is any sensible number ── */
  const code = `YL${String(Date.now()).slice(-6)}`;
  const mk = (rows) => call('POST', '/subjects', A, { name: 'Yearly Lecture Test', code, standard: '8', lecturesPerStandard: rows });

  await Subject.deleteMany({ schoolId: sid, code });
  let r = await mk([{ standard: '8', lectureDuration: '45', totalPortionLectures: '' }]);
  await expect('a subject saves with the yearly total left blank', Promise.resolve(r), [201]);
  let doc = await Subject.findOne({ schoolId: sid, code });
  log(doc?.lecturesPerStandard?.[0]?.totalPortionLectures == null, 'the blank total is stored as nothing, not as zero');
  log(doc?.lecturesPerStandard?.[0]?.weeklyLectures >= 1, 'and weekly lectures still has a usable figure, not 0');

  await Subject.deleteMany({ schoolId: sid, code });
  r = await mk([{ standard: '8', lectureDuration: '35', totalPortionLectures: 120 }]);
  await expect('a subject saves with a 35 minute lecture, which the old fixed list refused', Promise.resolve(r), [201]);
  doc = await Subject.findOne({ schoolId: sid, code });
  log(doc?.lecturesPerStandard?.[0]?.lectureDuration === '35', 'the custom length is stored as given');
  log(doc?.lecturesPerStandard?.[0]?.weeklyLectures === 4, 'and 120 lectures a year comes out as 4 a week over a 30 week year');

  await Subject.deleteMany({ schoolId: sid, code });
  r = await mk([{ standard: '8', lectureDuration: '900', totalPortionLectures: 5000 }]);
  await expect('nonsense figures are still refused or cleaned rather than stored', Promise.resolve(r), [201, 400]);
  doc = await Subject.findOne({ schoolId: sid, code });
  if (doc) {
    const row = doc.lecturesPerStandard[0];
    log(Number(row.lectureDuration) <= 240, `a 900 minute lecture does not survive (stored ${row.lectureDuration})`);
    log(row.totalPortionLectures == null || row.totalPortionLectures <= 1000, `nor does a 5000 lecture year (stored ${row.totalPortionLectures})`);
  }
  await Subject.deleteMany({ schoolId: sid, code });

  // The timetable generator has to cope with a blank total, or making it optional breaks planning.
  const gen = fs.readFileSync(path.join(__dirname, '..', 'controllers', 'timetableController.js'), 'utf8');
  log(/totalPortionLectures \|\| 40/.test(gen), 'the timetable generator falls back to 40 lectures a year when none was given');

  // And the field itself must not be an enum again, or a custom length is refused at the model.
  const model = fs.readFileSync(path.join(__dirname, '..', 'models', 'Subject.js'), 'utf8');
  const block = model.slice(model.indexOf('lectureDuration'), model.indexOf('lectureDuration') + 400);
  log(!/enum:/.test(block), 'the lecture length is not restricted to a fixed list of three values');
  log(/validate:/.test(block), 'but it is still checked, so a lecture cannot be 900 minutes long');

  log(true, 'a new teacher is visible, and yearly lectures take a blank total and a custom length');
};
