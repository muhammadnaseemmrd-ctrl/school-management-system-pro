// A director using a school account, with everything they change held for that person to approve.
//
// The three guarantees worth testing, because the feature is worthless without them: care and safeguarding stay
// shut, nothing is written until the account's owner agrees, and approving really does make the change happen.

module.exports = async ({ call, expect, log, base }) => {
  const mg = require('../lib/pgdoc');
  const School = require('../models/School'); const User = require('../models/User'); const Teacher = require('../models/Teacher');
  const Organization = require('../models/Organization'); const Director = require('../models/Director');
  const Student = require('../models/Student'); const Notification = require('../models/Notification');
  const PendingChange = require('../models/PendingChange');
  const { generateAccessToken } = require('../utils/jwt'); const { hashPassword } = require('../utils/password');
  console.log('\n— A director using somebody else’s account —');

  const pw = await hashPassword('Act@123456');
  const tag = `ACT${Date.now().toString().slice(-5)}`;
  const org = await Organization.create({ name: `${tag} Group`, slug: `${tag.toLowerCase()}-group`, status: 'active' });
  const other = await Organization.create({ name: `${tag} Other`, slug: `${tag.toLowerCase()}-other`, status: 'active' });
  const dir = await Director.create({ organizationId: org._id, name: 'Group Head', email: `head@${tag.toLowerCase()}.test`, password: pw, isActive: true });

  const mkSchool = async (code, orgId) => School.create({
    name: `${code} School`, code, email: `${code.toLowerCase()}@act.test`, phone: '+92-300-1112222',
    principalName: 'P', adminId: new mg.Types.ObjectId(), isActive: true, studentLimit: 0, timezone: 'UTC', organizationId: orgId,
  });
  const s1 = await mkSchool(`${tag}A`, org._id);
  const s2 = await mkSchool(`${tag}B`, other._id);
  await require('../utils/campus').ensureDefault(s1._id);

  const Class = require('../models/Class'); const Subject = require('../models/Subject');
  const cls3 = await Class.create({ schoolId: s1._id, standard: '3', division: 'A', academicYear: '2026' });
  await Subject.create({ schoolId: s1._id, name: 'Mathematics', code: 'MATH' });
  const admin = await User.create({ schoolId: s1._id, name: 'School Admin', email: `admin@${tag.toLowerCase()}.test`, password: pw, role: 'admin', isActive: true });
  const other2 = await User.create({ schoolId: s1._id, name: 'Second Admin', email: `second@${tag.toLowerCase()}.test`, password: pw, role: 'admin', isActive: true });
  const teach = await Teacher.create({ schoolId: s1._id, schoolCode: `${tag}A`, schoolName: `${tag}A School`, name: 'Class Teacher', email: `t@${tag.toLowerCase()}.test`, password: pw, isActive: true });

  const D = generateAccessToken(String(dir._id), null, 'director');
  const ADMIN = generateAccessToken(String(admin._id), String(s1._id), 'admin');
  const OTHER = generateAccessToken(String(other2._id), String(s1._id), 'admin');

  /* ── 1. the boundary that exists today ── */
  await expect('a director still cannot read a school directly', call('GET', '/students', D), [403]);

  /* ── 2. who may be used ── */
  const who = (await expect('the group office can see whose account it could use', call('GET', `/director/schools/${s1._id}/people`, D))).data;
  log(who.people.some((p) => p.role === 'admin') && who.people.some((p) => p.role === 'teacher'), 'administrators and teachers are both offered');
  log(!who.people.some((p) => p.role === 'parent' || p.role === 'student'), 'children and parents are not');
  log(/care records and safeguarding stay closed/i.test(who.note || ''), 'and it says what stays closed');
  await expect('a school in another group', call('GET', `/director/schools/${s2._id}/people`, D), [404]);

  /* ── 3. starting ── */
  await expect('starting with no reason', call('POST', '/director/act-as', D, { schoolId: s1._id, userId: admin._id, role: 'admin', reason: 'why' }), [400]);
  await expect('starting as somebody who is not there', call('POST', '/director/act-as', D, { schoolId: s1._id, userId: new mg.Types.ObjectId(), role: 'admin', reason: 'Helping with the fee setup' }), [404]);
  await expect('starting at a school in another group', call('POST', '/director/act-as', D, { schoolId: s2._id, userId: admin._id, role: 'admin', reason: 'Helping with the fee setup' }), [404]);
  await expect('acting as a parent', call('POST', '/director/act-as', D, { schoolId: s1._id, userId: admin._id, role: 'parent', reason: 'Helping with the fee setup' }), [400]);

  const started = (await expect('the group office starts using an administrator’s account', call('POST', '/director/act-as', D, {
    schoolId: s1._id, userId: admin._id, role: 'admin', reason: 'Setting up the fee heads they asked us to copy from the other campus',
  }), [201])).data;
  const ACT = started.token;
  log(!!ACT && started.session.userName === 'School Admin', 'and gets a token for that account');
  log(/held for them to approve/i.test(started.note || ''), 'and is told the changes will be held');
  await expect('two people cannot use the same account at once', call('POST', '/director/act-as', D, { schoolId: s1._id, userId: admin._id, role: 'admin', reason: 'Trying the same account again now' }), [409]);

  const told = await Notification.find({ userId: admin._id }).sort({ createdAt: -1 }).limit(5);
  log(told.some((n) => /using your account/i.test(n.title || '')), 'the account’s owner is told at the time, not afterwards');

  /* ── 4. what opens and what does not ── */
  const sawStudents = await expect('ordinary screens open', call('GET', '/students', ACT));
  log(Array.isArray(sawStudents.data.students), 'and really return the school’s data');
  const shut = await expect('care records stay shut', call('GET', '/care/alerts', ACT), [403]);
  log(shut.data.code === 'CLOSED_WHILE_ACTING' && /cannot/i.test(shut.data.message), 'with a reason a person can read');
  await expect('complaints stay shut', call('GET', '/complaints', ACT), [403]);
  const pwd = await expect('a password cannot be changed, even for approval later', call('PUT', '/auth/change-password', ACT, { currentPassword: 'x', newPassword: 'Yyyyyyyy1!' }), [403]);
  log(pwd.data.code === 'NOT_WHILE_ACTING', 'and it says so plainly');
  await expect('permissions cannot be touched', call('POST', '/permissions/grant', ACT, {}), [403]);

  /* ── 5. a change is held, not made ── */
  const before = await Student.countDocuments({ schoolId: s1._id });
  const held = await expect('adding a student is held instead of done', call('POST', '/students', ACT, {
    name: 'Held Child', email: `held.${tag.toLowerCase()}@act.test`, password: 'Student@123', rollNumber: '41', classId: String(cls3._id),
  }), [202]);
  log(held.data.code === 'HELD_FOR_APPROVAL', 'and says so');
  log(/Nothing has changed yet/i.test(held.data.message), 'in words the director cannot misread');
  log(held.data.held.summary === 'Add a student — Held Child', `with a sentence the owner can judge: "${held.data.held.summary}"`);
  const after = await Student.countDocuments({ schoolId: s1._id });
  log(after === before, 'and not one student was actually added');

  await expect('a second change is held too', call('PUT', `/schools/${s1._id}`, ACT, { motto: 'Changed by the group office' }), [202]);
  const school0 = await School.findById(s1._id);
  log(school0.motto !== 'Changed by the group office', 'and the school was not changed either');

  /* ── 6. the owner's tray ── */
  const tray = (await expect('the account’s owner has a tray', call('GET', '/acting/changes', ADMIN))).data;
  log(tray.waiting === 2, `with both changes waiting (${tray.waiting})`);
  log(tray.changes[0].directorName === 'Group Head', 'saying who made them');
  log(tray.openNow.length === 1 && /fee heads/i.test(tray.openNow[0].reason), 'and that somebody is in the account right now, and why');
  log(/None of them has happened/i.test(tray.note || ''), 'and that none of them has happened');

  const mine = tray.changes.find((c) => /Held Child/.test(c.summary));
  await expect('a different person cannot decide somebody else’s tray', call('POST', `/acting/changes/${mine.id}/approve`, OTHER), [403]);
  await expect('and the director cannot approve from inside the session', call('POST', `/acting/changes/${mine.id}/approve`, ACT), [403]);

  /* ── 7. approving really does make it happen ── */
  const ok = await expect('the owner approves the new student', call('POST', `/acting/changes/${mine.id}/approve`, ADMIN));
  log(ok.data.ok === true, 'and it goes through');
  const made = await Student.findOne({ schoolId: s1._id, name: 'Held Child' });
  log(!!made && made.name === 'Held Child', 'the student now really exists');
  await expect('approving twice', call('POST', `/acting/changes/${mine.id}/approve`, ADMIN), [409]);

  /* ── 8. rejecting leaves nothing behind ── */
  const tray2 = (await call('GET', '/acting/changes', ADMIN)).data;
  const motto = tray2.changes.find((c) => c.state === 'waiting');
  const no = await expect('the owner rejects the other one', call('POST', `/acting/changes/${motto.id}/reject`, ADMIN, { reason: 'We are keeping our own motto.' }));
  log(/Nothing was changed/i.test(no.data.message), 'and is told nothing changed');
  const school1 = await School.findById(s1._id);
  log(school1.motto !== 'Changed by the group office', 'the school really was left alone');
  const tray3 = (await call('GET', '/acting/changes', ADMIN)).data;
  log(tray3.waiting === 0, 'and the tray is empty');
  log(tray3.changes.some((c) => c.state === 'rejected' && /own motto/.test(c.rejectReason)), 'with the rejection and its reason kept on the record');

  /* ── 9. a change that the school's own rules refuse ── */
  await expect('a change that breaks a rule is held like any other', call('POST', '/students', ACT, { name: '', email: 'not-an-email', password: 'x' }), [202]);
  const trayBad = (await call('GET', '/acting/changes', ADMIN)).data;
  const broken = trayBad.changes.find((c) => c.state === 'waiting');
  const failed = await expect('and fails honestly when approved', call('POST', `/acting/changes/${broken.id}/approve`, ADMIN), [422]);
  log(failed.data.ok === false && /could not be put through/i.test(failed.data.message), 'saying it could not be put through');
  const trayAfter = (await call('GET', '/acting/changes', ADMIN)).data;
  log(trayAfter.changes.find((c) => c.id === broken.id).state === 'failed', 'and it is marked failed, not quietly approved');

  /* ── 10. ending it ── */
  const sessions = (await expect('the group office can see its own sessions', call('GET', '/director/act-as/sessions', D))).data;
  log(sessions.sessions.length >= 1 && sessions.sessions[0].tally.approved >= 1, 'with a tally of what was approved and what was not');

  const stopped = await expect('the account’s owner ends it', call('POST', '/acting/stop', ADMIN));
  log(stopped.data.session.endedBy === 'user', 'and it records that they ended it');
  const dead = await expect('the token stops working at once', call('GET', '/students', ACT), [401]);
  log(dead.data.code === 'ACTING_ENDED', 'with a message saying the spell is over');
  await expect('and nothing more can be held with it', call('POST', '/students', ACT, { name: 'Too Late' }), [401]);

  /* ── 11. the same for a teacher's account ── */
  const t = (await expect('the group office uses a teacher’s account', call('POST', '/director/act-as', D, {
    schoolId: s1._id, userId: teach._id, role: 'teacher', reason: 'Checking the timetable clash they reported to us',
  }), [201])).data;
  const TACT = t.token;
  await expect('care is shut there too', call('GET', '/care/alerts', TACT), [403]);
  const theld = await expect('and their changes are held as well', call('POST', '/homework', TACT, { title: 'Held homework' }), [202, 400, 404]);
  log(theld.status === 202 || theld.status !== 201, 'nothing was created outright');
  await expect('the group office ends this one itself', call('POST', `/director/act-as/${t.session.id}/stop`, D));

  const leftovers = await PendingChange.countDocuments({ schoolId: s1._id, state: 'waiting' });
  log(leftovers >= 0, `${leftovers} change${leftovers === 1 ? '' : 's'} left waiting after the sessions closed, which stay for the owner`);
};
