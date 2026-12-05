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


  /* ── 3. what a school can hand a teacher ──
   *
   * Only one family named a teacher as its subject, so the documents popup offered a staff badge
   * and nothing else — a certificate of appreciation could be drawn but never issued to one.
   * A certificate and an official letter can now be made out to either, and which one a design
   * suits is read from the fields it uses, so nobody is offered a certificate that would print a
   * blank name.
   */
  const F = require('../utils/studio/fields');
  log(F.subjectsOf('certificate').includes('teacher') && F.subjectsOf('certificate').includes('student'),
    'a certificate can be made out to a student or to a member of staff');
  log(F.subjectsOf('letter').includes('teacher'), 'and so can an official letter');
  log(!F.mayIssueTo('idCard', 'teacher') && !F.mayIssueTo('staffBadge', 'student'),
    'but a student ID card is still a student\'s, and a staff badge still a staff member\'s');
  log(F.FAMILY_GROUPS.letter.includes('staff'), 'a letter can name the member of staff it is written to');

  await call('GET', '/studio/templates', A);   // first visit seeds the originals

  const t2 = await call('POST', '/teachers', A, { name: 'Sadia Documents', email: `sadia.docs.${Date.now()}@demo.school`, password: 'Teach@123' });
  const tid = t2.data?.teacher?._id;
  const mine = await expect('the documents popup opens for a teacher', call('GET', `/studio/person/teacher/${tid}`, A));
  const offered = (mine.data?.designs || []).filter((x) => x.ready);
  log(offered.length > 1, `more than one document is offered for a teacher (${offered.length}: ${offered.map((x) => x.name).join(', ')})`);
  log(offered.some((x) => x.family === 'staffBadge'), '  the staff badge is there');
  log(offered.some((x) => x.family === 'certificate' && x.kind === 'appreciation'), '  and a certificate of appreciation');
  log(offered.some((x) => x.family === 'letter'), '  and a letter');
  log(!offered.some((x) => /Leaving|Character|Conduct/i.test(x.name)),
    '  but not the student certificates, which would print a blank name on a teacher');

  const kid = await require('../models/Student').findOne({ schoolId: sid });
  const theirs = await expect('and still opens for a student', call('GET', `/studio/person/student/${kid._id}`, A));
  const forKid = (theirs.data?.designs || []).filter((x) => x.ready);
  log(forKid.some((x) => x.family === 'idCard') && forKid.some((x) => x.family === 'certificate'),
    `a student is still offered their own documents (${forKid.length})`);
  log(!forKid.some((x) => /\(staff\)|Staff letter|Certificate of Service/i.test(x.name)),
    'and is not offered the staff ones');

  const cert = offered.find((x) => x.family === 'certificate' && x.kind === 'appreciation');
  const issuedCert = await expect('a certificate of appreciation can be issued to a teacher',
    call('POST', '/studio/issue', A, { templateId: cert._id, subjectIds: [tid], subjectType: 'teacher', custom: { citation: 'ten years of service' } }), [201]);
  const one = (issuedCert.data?.issued || [])[0];
  log(!!one && one.subjectName === 'Sadia Documents', `it is made out to the teacher by name (${one?.subjectName})`);
  log(!!one?.serial, `and carries a serial (${one?.serial})`);
  const Issuance = require('../models/DocIssuance');
  const issuedRow = await Issuance.findById(one._id);
  log(issuedRow?.subjectType === 'teacher', 'the record says it was issued to a teacher, not a student');
  log(issuedRow?.snapshot?.values?.['staff.name'] === 'Sadia Documents', 'and the staff name is filled in on the document itself');

  await expect('a staff badge still cannot be made out to a student',
    call('POST', '/studio/issue', A, { templateId: offered.find((x) => x.family === 'staffBadge')._id, subjectIds: [String(kid._id)], subjectType: 'student' }), [422]);

  const picker = await expect('the studio picker can list staff for a certificate',
    call('GET', '/studio/subjects?family=certificate&subjectType=teacher', A));
  log((picker.data?.subjects || picker.data?.options || []).length > 0 || Array.isArray(picker.data),
    'the picker returns people for a staff certificate');

  await require('../models/Teacher').deleteOne({ _id: tid });

  log(true, 'a new teacher is visible, yearly lectures take a blank total and a custom length, and a teacher can be given a certificate');
};
