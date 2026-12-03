// Children who need more than the usual.
//
// The one thing worth testing hardest: a teacher is told what to do and is never told why. Everything else — the
// family's agreement, the review date, the arrangements reaching the exam officer — serves that.

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const P = tokens.parent;
  const AssessAccess = require('../models/AssessAccess');
  console.log('\n— Support for children who need more than the usual —');

  const students = (await call('GET', '/students', A)).data.students || [];
  const child = students[0];
  if (!child) { log(false, 'there is a child to work with'); return; }

  /* ── 1. the two lists, and why they are apart ── */
  const meta = (await expect('the catalogue of needs, adjustments and facilities', call('GET', '/inclusion/meta', A))).data;
  log(meta.needs.length >= 10, `${meta.needs.length} kinds of need`);
  log(meta.adjustments.length >= 30, `${meta.adjustments.length} things a school can do differently`);
  log(meta.facilities.length >= 15, `${meta.facilities.length} facilities a school can say it has`);
  log(meta.categories.some((c) => c.id === 'people') && meta.categories.some((c) => c.id === 'access'), 'including the people and getting-about categories, not just exam ones');
  log(meta.facilities.some((f) => /ramp/i.test(f.label)) && meta.facilities.some((f) => /resource room/i.test(f.label)) && meta.facilities.some((f) => /shadow/i.test(f.label)), 'ramps, a resource room and shadow teachers are all on the list');
  log(/A need says something about the child and is private/i.test(meta.note || ''), 'and the catalogue itself explains the split');

  const sug = (await expect('suggestions for a child who cannot see well and uses a wheelchair', call('GET', '/inclusion/suggest?needs=vision,mobility', A))).data;
  log(sug.suggested.some((s) => s.id === 'large-print') && sug.suggested.some((s) => s.id === 'ground-floor'), 'large print and ground-floor lessons are both offered');
  log(!sug.suggested.some((s) => s.id === 'speech-therapy'), 'and nothing that has no bearing on those needs');
  log(/starting point only/i.test(sug.note || ''), 'said as a prompt, not a prescription');

  /* ── 2. a plan ── */
  const plan = (await expect('a plan is written for a child', call('PUT', '/inclusion/plans', A, {
    studentId: child._id,
    needs: ['vision', 'mobility'],
    diagnosisNote: 'Low vision since birth; uses a wheelchair outdoors.',
    summary: 'Agreed with the family in November.',
    adjustments: [
      { id: 'large-print', detail: '18pt' },
      { id: 'front-seat', detail: 'front left, away from the window' },
      { id: 'extra-time', detail: '25%' },
      { id: 'ground-floor' },
      { id: 'separate-room' },
    ],
    classroomNote: 'Hand her the sheet, do not point at the board. She will ask if she needs help.',
  }), [201])).data.plan;
  log(plan.state === 'Draft', 'it starts as a draft');
  log(plan.adjustments.length === 5 && plan.adjustments.every((a) => a.label), 'with its adjustments named in words');
  log(plan.needLabels.includes('Sight'), 'and the needs named too, for the people entitled to see them');

  /* ── 3. the family's agreement is what makes it real ── */
  const noConsent = await expect('it cannot start without the family’s agreement', call('POST', `/inclusion/plans/${plan.id}/activate`, A), [422]);
  log(noConsent.data.code === 'NEEDS_CONSENT' && /without their family/i.test(noConsent.data.message), 'and it says so in those words');

  await call('PUT', '/inclusion/plans', A, { studentId: child._id, needs: ['vision', 'mobility'], adjustments: plan.adjustments.map((a) => ({ id: a.id, detail: a.detail })), consentGiven: true, consentNote: 'Mother agreed at the November meeting.' });
  const noReview = await expect('nor without a date to look at it again', call('POST', `/inclusion/plans/${plan.id}/activate`, A), [422]);
  log(/stops being true/i.test(noReview.data.message), 'because a plan nobody revisits stops being true');

  await call('PUT', '/inclusion/plans', A, {
    studentId: child._id, needs: ['vision', 'mobility'], consentGiven: true, consentNote: 'Mother agreed at the November meeting.',
    reviewOn: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
    adjustments: plan.adjustments.map((a) => ({ id: a.id, detail: a.detail })),
    classroomNote: 'Hand her the sheet, do not point at the board.',
  });
  const live = (await expect('with both, it starts', call('POST', `/inclusion/plans/${plan.id}/activate`, A))).data.plan;
  log(live.state === 'Active', 'and is active');

  /* ── 4. what a teacher sees, and what they do not ── */
  const mine = (await expect('a teacher opens the plan', call('GET', `/inclusion/plans/${plan.id}`, T))).data;
  const flat = JSON.stringify(mine);
  log(mine.full === false, 'and gets the teaching version');
  log(/large print|Large print/i.test(flat), 'which tells them what to do');
  log(!/Low vision since birth/.test(flat), 'but not the diagnosis note');
  log(!/"needs"/.test(flat) && !/Sight/.test(flat), 'and not the needs at all');
  log(/why is private/i.test(mine.plan.note || ''), 'and it says plainly that the reason is private');

  const adminSees = (await call('GET', `/inclusion/plans/${plan.id}`, A)).data;
  log(adminSees.full === true && /Low vision since birth/.test(JSON.stringify(adminSees)), 'an administrator sees the whole thing');
  log(adminSees.plan.diagnosisNote.includes('Low vision since birth'), 'and the family\u2019s own account survived two later edits that never mentioned it');

  /* ── 5. goals ── */
  const withGoal = (await expect('a goal is set', call('POST', `/inclusion/plans/${plan.id}/goal`, A, { text: 'Reads a worksheet in 18pt without help by March.' }))).data.plan;
  log(withGoal.goals.length === 1 && withGoal.goals[0].state === 'working', 'and starts as something being worked on');
  const met = (await expect('and later marked met', call('POST', `/inclusion/plans/${plan.id}/goal`, A, { goalId: withGoal.goals[0]._id, state: 'met', note: 'Managed it in February.' }))).data.plan;
  log(met.goals[0].state === 'met', 'which is recorded');
  await expect('a goal with no words', call('POST', `/inclusion/plans/${plan.id}/goal`, A, { text: 'x' }), [400]);

  /* ── 6. the exam officer gets what changes a paper ── */
  const sent = (await expect('the exam arrangements are sent on', call('POST', `/inclusion/plans/${plan.id}/to-exams`, A), [200, 201])).data;
  log(sent.sent === true && sent.arrangement.status === 'Requested', 'as a request, not as something already in force');
  log(sent.arrangement.extraTimePct === 25, 'with the 25% read out of the plan rather than retyped');
  log(sent.arrangement.largeText === true && sent.arrangement.separateSitting === true, 'and the large print and separate room set as flags the exam screens already read');
  log(/Nothing is in force until they do/i.test(sent.note || ''), 'and it says the exam officer still has to agree');

  const again = (await expect('sending the same thing twice', call('POST', `/inclusion/plans/${plan.id}/to-exams`, A))).data;
  log(again.sent === false && /already has exactly this/i.test(again.note), 'changes nothing and says so');

  const rows = await AssessAccess.find({ studentId: child._id, mode: 'access' });
  log(rows.length === 1, 'there is one standing arrangement, not one per adjustment');
  log(!/Low vision since birth/.test(JSON.stringify(rows)), 'and the diagnosis did not travel to the exam officer with it');

  /* ── 7. what the school itself has ── */
  const fac0 = (await expect('the school records what it can offer', call('GET', '/inclusion/facilities', A))).data;
  log(fac0.has.length === 0, 'nothing is claimed to begin with');
  log(/deserves an honest answer/i.test(fac0.note || ''), 'and the screen asks for honesty rather than optimism');

  await expect('it says what it has', call('PUT', '/inclusion/facilities', A, {
    has: ['ramps', 'accessible-toilet', 'resource-room', 'resource-teacher', 'nurse'],
    notes: { ramps: 'At the main gate and the science block. Not the old hall.' },
    statement: 'We take children with physical and learning needs. We cannot yet support a child who needs full-time nursing.',
    contactName: 'Mrs Rana', contactEmail: 'inclusion@demo.school', showToFamilies: true,
  }));
  const fam = (await expect('a parent can read it', call('GET', '/inclusion/facilities/families', P))).data;
  log(fam.shown === true && fam.has.some((h) => /Ramps/i.test(h.label)), 'and sees what the school has');
  log(fam.has.find((h) => h.id === 'ramps').note.includes('Not the old hall'), 'including the honest caveat on it');
  log(fam.missing.some((m) => /lift/i.test(m.label)), 'and plainly what it does not have');
  log(/Ask the office/i.test(fam.note || ''), 'with somewhere to go for anything else');

  await expect('a school that has not published anything', call('PUT', '/inclusion/facilities', A, { has: ['ramps'], showToFamilies: false }));
  const hidden = (await call('GET', '/inclusion/facilities/families', P)).data;
  log(hidden.shown === false, 'shows families nothing');

  /* ── 8. who may do what ── */
  await expect('a teacher cannot write a plan', call('PUT', '/inclusion/plans', T, { studentId: child._id, needs: ['vision'] }), [403]);
  await expect('nor activate one', call('POST', `/inclusion/plans/${plan.id}/activate`, T), [403]);
  await expect('nor change what the school claims to have', call('PUT', '/inclusion/facilities', T, { has: [] }), [403]);
  await expect('a parent cannot read the plans', call('GET', '/inclusion/plans', P), [403]);
  await expect('nor a child', call('GET', '/inclusion/plans', tokens.student), [403]);

  /* ── 9. closing ── */
  await expect('closing without a reason', call('POST', `/inclusion/plans/${plan.id}/close`, A, { reason: '' }), [400]);
  const closed = (await expect('closing with one', call('POST', `/inclusion/plans/${plan.id}/close`, A, { reason: 'She has moved to another school.' }))).data.plan;
  log(closed.state === 'Closed' && /moved to another school/.test(closed.closedReason), 'and the reason is kept');
  const teacherList = (await call('GET', '/inclusion/plans', T)).data;
  log(!(teacherList.plans || []).some((p) => p.id === plan.id), 'a closed plan drops off the teachers’ list');
};
