// Mastery, spaced review, pathways and portfolios (M10).
//
// Five rules carry this whole area, and each is the kind that gets quietly broken:
//
//   · a diagnostic never counts towards mastery or a grade — otherwise learners learn to
//     under-perform on it and the diagnosis stops telling anybody anything;
//   · mastery needs the evidence the school asked for, not one lucky answer;
//   · a corrected mark recomputes rather than being patched, because evidence is append-only;
//   · a route a learner is moved along is deterministic, and a teacher's override is recorded
//     against what the rule would have done, and can be undone;
//   · a portfolio is private until the learner widens it, a shared link always expires and never
//     carries a child's face, and a deletion request is neither instant nor refused.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const S = tokens.student; const P = tokens.parent;
  const School = mongoose.model('School');
  const Student = mongoose.model('Student');
  const StoredFile = mongoose.model('StoredFile');
  const LearnEvidence = mongoose.model('LearnEvidence');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));
  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const dayAdd = (n) => new Date(new Date(`${today}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

  // The student token belongs to Ayesha; evidence is recorded against her so she can read it back.
  const me = await Student.findOne({ schoolId: school._id, email: 'ayesha.khan@demo.school' });
  const kid = me || (await Student.find({ schoolId: school._id }))[0];

  // Outcomes to measure against, from M03.
  const fw = await expect('a framework', call('POST', '/curriculum-map/frameworks', A, { code: 'M10-FW', title: 'Mastery test outcomes', origin: 'School' }));
  const o1 = await expect('an outcome', call('POST', `/curriculum-map/frameworks/${fw.data._id}/outcomes`, A,
    { code: 'M1', statement: 'Students will be able to add two-digit numbers' }));
  const o2 = await expect('another', call('POST', `/curriculum-map/frameworks/${fw.data._id}/outcomes`, A,
    { code: 'M2', statement: 'Students will be able to subtract two-digit numbers' }));
  const out1 = o1.data.outcome._id; const out2 = o2.data.outcome._id;

  log(true, '--- a diagnostic never counts ---');

  const meta = await expect('the vocabulary', call('GET', '/mastery/meta', A));
  log(/the diagnosis would stop telling anybody the truth/i.test(meta.data.notes?.diagnostics || ''),
    'the rule about diagnostics is stated, with the reason');

  const tryEnable = await call('PUT', '/mastery/settings', A, { scope: 'school', diagnosticsCount: true });
  log(tryEnable.status === 400 && /under-perform/i.test(tryEnable.data.message || ''),
    'and a school that tries to make diagnostics count is refused, with the reason rather than a silent ignore');

  await expect('the school sets its threshold', call('PUT', '/mastery/settings', A,
    { scope: 'school', thresholdPercent: 80, minAttempts: 3, minDays: 2, staleAfterDays: 180 }));

  const diag = await expect('a diagnostic is recorded, badly answered', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out1, purpose: 'diagnostic', sourceType: 'Assessment',
    onDate: dayAdd(-20), scored: 1, outOf: 10,
  }));
  log(diag.data.counted === false, 'it is marked as not counting');
  log(/counts towards nothing/i.test(diag.data.note || ''), 'and says so');

  const afterDiag = await expect('mastery is asked', call('GET', `/mastery/students/${kid._id}`, T));
  const row1 = (afterDiag.data.outcomes || []).find((o) => sid(o.outcomeId) === sid(out1));
  log(!row1 || row1.state === 'no-evidence',
    'the badly-answered diagnostic has not made the learner look like they are struggling for marks');

  const gaps = await expect('but the diagnostic itself is read for gaps', call('GET', `/mastery/students/${kid._id}/diagnostic`, T));
  log((gaps.data.gaps || []).some((g) => sid(g.outcomeId) === sid(out1)),
    'the gap it found is reported, which is what a diagnostic is for');
  log(/counts towards nothing/i.test(gaps.data.note || ''), 'and the report repeats that it counts towards nothing');

  log(true, '--- one good answer is not mastery ---');

  await expect('one correct answer', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out1, purpose: 'formative', sourceType: 'Homework', onDate: dayAdd(-5), scored: 10, outOf: 10,
  }));
  const one = await expect('mastery is asked again', call('GET', `/mastery/students/${kid._id}`, T));
  const r1 = one.data.outcomes.find((o) => sid(o.outcomeId) === sid(out1));
  log(r1.state === 'promising' && r1.percent === 100, 'a hundred per cent on one attempt is promising, not mastered');
  log(/One good afternoon is not yet learning/i.test(r1.why || ''), 'and the reason says why in words');
  log(r1.confidence === 'thin', 'with the confidence called thin, because that is all the evidence there is');

  await expect('a second, on another day', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out1, purpose: 'formative', sourceType: 'Homework', onDate: dayAdd(-4), scored: 8, outOf: 10,
  }));
  await expect('and a third', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out1, purpose: 'summative', sourceType: 'Marks', onDate: dayAdd(-3), scored: 9, outOf: 10,
  }));
  const three = await expect('now', call('GET', `/mastery/students/${kid._id}`, T));
  const r3 = three.data.outcomes.find((o) => sid(o.outcomeId) === sid(out1));
  log(r3.state === 'mastered' && r3.attempts === 3 && r3.days === 3, 'three attempts over three days clears the school’s bar');
  log(/over 3 attempts on 3 separate days/i.test(r3.why || ''), 'and the reason shows the working');

  const impossible = await call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out1, purpose: 'formative', sourceType: 'Homework', scored: 15, outOf: 10,
  });
  log(impossible.status === 400, 'a score higher than the total is refused');

  log(true, '--- a corrected mark recomputes rather than being patched ---');

  const wrong = await expect('a mark is entered wrongly', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out2, purpose: 'summative', sourceType: 'Marks', onDate: dayAdd(-6), scored: 2, outOf: 10,
  }));
  await expect('twice more', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out2, purpose: 'summative', sourceType: 'Marks', onDate: dayAdd(-5), scored: 9, outOf: 10,
  }));
  await expect('and again', call('POST', '/mastery/evidence', T, {
    studentId: kid._id, outcomeId: out2, purpose: 'summative', sourceType: 'Marks', onDate: dayAdd(-4), scored: 9, outOf: 10,
  }));
  const before = await call('GET', `/mastery/students/${kid._id}`, T);
  const b2 = before.data.outcomes.find((o) => sid(o.outcomeId) === sid(out2));
  log(b2.state !== 'mastered', 'the wrong mark is holding the learner below the threshold');

  const noReason = await call('POST', `/mastery/evidence/${wrong.data.evidence._id}/correct`, T, { scored: 9 });
  log(noReason.status === 400, 'a correction with no reason is refused');

  const fixed = await expect('the mark is corrected', call('POST', `/mastery/evidence/${wrong.data.evidence._id}/correct`, T,
    { scored: 9, reason: 'Two pages of the script were not marked.' }));
  log(sid(fixed.data.corrected.supersedes) === sid(wrong.data.evidence._id), 'the correction points at what it replaces');
  const old = await LearnEvidence.findById(wrong.data.evidence._id);
  log(old && sid(old.supersededBy) && old.scored === 2, 'the original is kept, marked superseded, with its original figure');
  log(fixed.data.nowSays && fixed.data.nowSays.state === 'mastered',
    'and mastery is already right, because it is worked out from the rows rather than stored');
  log(/already right/i.test(fixed.data.note || ''), 'which the reply says');

  const twice = await call('POST', `/mastery/evidence/${wrong.data.evidence._id}/correct`, T, { scored: 8, reason: 'again' });
  log(twice.status === 400, 'and a superseded row cannot be corrected again; the current one is');

  log(true, '--- mastery goes stale ---');

  const o3 = await expect('a third outcome', call('POST', `/curriculum-map/frameworks/${fw.data._id}/outcomes`, A,
    { code: 'M3', statement: 'Students will be able to name the planets' }));
  for (const d of [-400, -399, -398]) {
    await call('POST', '/mastery/evidence', T, {
      studentId: kid._id, outcomeId: o3.data.outcome._id, purpose: 'formative', sourceType: 'Homework',
      onDate: dayAdd(d), scored: 10, outOf: 10,
    });
  }
  const stale = await expect('a year later', call('GET', `/mastery/students/${kid._id}`, T));
  const r4 = stale.data.outcomes.find((o) => sid(o.outcomeId) === sid(o3.data.outcome._id));
  log(r4.state === 'stale' && r4.stale === true, 'something shown a year ago and never since is not current knowledge');
  log(/needing to be shown again/i.test(r4.why || ''), 'and the reason says so');

  log(true, '--- spaced review, scheduled by a rule you can say out loud ---');

  const due = await expect('what is due', call('GET', `/mastery/review/due/${kid._id}`, T));
  log(Array.isArray(due.data.cards), 'there is a queue');
  log(due.data.cards.length > 0, 'and practising an outcome put a card in it without a separate set-up step');

  const card = due.data.cards[0];
  const noAnswer = await call('POST', `/mastery/review/${card._id}/answer`, T, {});
  log(noAnswer.status === 400, 'answering without saying right or wrong is refused');

  const right1 = await expect('answered right', call('POST', `/mastery/review/${card._id}/answer`, T, { right: true }));
  log(right1.data.card.intervalDays === 1 && right1.data.card.streak === 1, 'the first right answer brings it back tomorrow');
  log(/comes back in 1 day/i.test(right1.data.why || ''), 'and says why');

  const right2 = await expect('and again', call('POST', `/mastery/review/${card._id}/answer`, T, { right: true }));
  log(right2.data.card.intervalDays === 3, 'the second takes it to three days');
  const right3 = await expect('and again', call('POST', `/mastery/review/${card._id}/answer`, T, { right: true }));
  log(right3.data.card.intervalDays > 3, 'and from there the gap grows');
  log(/the gap grew from/i.test(right3.data.why || ''), 'with the growth stated, not implied');

  const wrongNow = await expect('then wrong', call('POST', `/mastery/review/${card._id}/answer`, T, { right: false }));
  log(wrongNow.data.card.intervalDays === 1 && wrongNow.data.card.streak === 0, 'a wrong answer resets it to tomorrow');
  log(wrongNow.data.card.ease < right3.data.card.ease, 'and the gaps grow more slowly from then on');
  log(/grow more slowly/i.test(wrongNow.data.why || ''), 'which is said');

  const ownQueue = await expect('the learner opens their own queue', call('GET', '/mastery/review/due', S));
  log(ownQueue.status === 200, 'they can, because it is theirs');

  log(true, '--- a route that cannot loop or strand a learner ---');

  const loop = await call('POST', '/mastery/pathways', A, {
    title: 'Looping route', steps: [
      { key: 'a', title: 'A', next: [{ when: 'always', goTo: 'b' }] },
      { key: 'b', title: 'B', next: [{ when: 'always', goTo: 'a' }] },
    ],
  });
  log(loop.status === 400 && /loop/i.test(loop.data.message || ''),
    'a route that loops is refused: a learner following the rules would never leave it');

  const dangling = await call('POST', '/mastery/pathways', A, {
    title: 'Dead end', steps: [{ key: 'a', title: 'A', next: [{ when: 'always', goTo: 'nowhere' }] }],
  });
  log(dangling.status === 400 && /not a step on this pathway/i.test(dangling.data.message || ''),
    'and one that branches to a step that does not exist, before a learner reaches the dead end');

  const dupKey = await call('POST', '/mastery/pathways', A, {
    title: 'Two names', steps: [{ key: 'a', title: 'A' }, { key: 'a', title: 'Also A' }],
  });
  log(dupKey.status === 400 || dupKey.status === 500, 'two steps with one name are refused, because a branch to it would be ambiguous');

  const path = await expect('a real pathway', call('POST', '/mastery/pathways', A, {
    title: 'Two-digit arithmetic', subject: '', kind: 'core',
    steps: [
      { key: 'add', title: 'Adding', outcomeId: out1, next: [
        { when: 'mastered', goTo: 'sub' },
        { when: 'below', percent: 50, goTo: 'add-again', needsTeacher: true },
      ] },
      { key: 'add-again', title: 'Adding, again', outcomeId: out1, next: [{ when: 'mastered', goTo: 'sub' }] },
      { key: 'sub', title: 'Subtracting', outcomeId: out2, next: [] },
    ],
  }));

  const notPublished = await call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/advance`, T);
  log(notPublished.status === 400, 'a learner cannot be put on an unpublished route');

  const untied = await expect('a route that branches on performance with nothing to measure',
    call('POST', '/mastery/pathways', A, { title: 'Untied', steps: [{ key: 'x', title: 'X', next: [{ when: 'mastered', goTo: 'x2' }] }, { key: 'x2', title: 'X2' }] }));
  const pubUntied = await call('POST', `/mastery/pathways/${untied.data._id}/publish`, A);
  log(pubUntied.status === 400 && /nothing to measure/i.test(pubUntied.data.message || ''),
    'publishing it is refused, because its rule could never fire');

  await expect('the real one is published', call('POST', `/mastery/pathways/${path.data._id}/publish`, A));

  const moved = await expect('the learner is advanced', call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/advance`, T));
  log(moved.data.moved === true && moved.data.currentKey === 'sub', 'having mastered adding, they go to subtracting');
  log(moved.data.decision.rule === 'mastered', 'and the rule that decided comes back with the answer');
  log(/mastered/i.test(moved.data.decision.why || ''), 'with its reasoning, so it can be explained to a parent');

  const again = await expect('asking twice', call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/advance`, T));
  log(again.data.decision.rule !== 'mastered' || again.data.currentKey === 'sub',
    'the same evidence gives the same answer, because the branching is deterministic');

  log(true, '--- an override is recorded against what the rule would have done ---');

  const noWhy = await call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/override`, T, { toKey: 'add-again' });
  log(noWhy.status === 400 && /indistinguishable from a mistake/i.test(noWhy.data.message || ''),
    'an override with no reason is refused');

  const nowhere = await call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/override`, T,
    { toKey: 'not-a-step', reason: 'x' });
  log(nowhere.status === 400, 'and one to a step that does not exist');

  const ov = await expect('the teacher moves them back anyway', call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/override`, T,
    { toKey: 'add-again', reason: 'She can do it on paper but not in her head. Another week of practice.' }));
  log(ov.data.currentKey === 'add-again', 'the learner is moved');
  log(!!ov.data.ruleWouldHave, 'and what the rule would have done is recorded beside it');

  const pos = await expect('the position is read', call('GET', `/mastery/pathways/${path.data._id}/students/${kid._id}`, T));
  log((pos.data.overrides || []).length === 1, 'the override is visible to whoever looks next');
  log(pos.data.overrides[0].reason.includes('on paper'), 'with the teacher’s reason');
  log(pos.data.overrides[0].byName !== undefined, 'and who did it');

  const rev = await expect('and it is undone', call('POST', `/mastery/pathways/${path.data._id}/students/${kid._id}/reverse`, T));
  log(rev.data.currentKey === 'sub', 'the learner goes back where they were');
  const pos2 = await call('GET', `/mastery/pathways/${path.data._id}/students/${kid._id}`, T);
  log((pos2.data.overrides || []).length === 1 && pos2.data.overrides[0].reversed === true,
    'and the override is kept, marked reversed, rather than deleted');

  log(true, '--- a portfolio is private until the learner says otherwise ---');

  await expect('a portfolio is set up', call('PUT', `/mastery/portfolios/${kid._id}`, A, { title: 'My work', kind: 'general' }));

  const teacherPeek = await call('GET', `/mastery/portfolios/${kid._id}`, T);
  log(teacherPeek.status === 403 && /has not shared/i.test(teacherPeek.data.message || ''),
    'a teacher cannot read it until the learner shares it');
  const parentPeek = await call('GET', `/mastery/portfolios/${kid._id}`, P);
  log(parentPeek.status === 403, 'nor can a family');
  const ownerSees = await expect('the learner can', call('GET', `/mastery/portfolios/${kid._id}`, S));
  log(ownerSees.data.as === 'owner', 'as its owner');

  const staffWiden = await call('PUT', `/mastery/portfolios/${kid._id}`, T, { visibleTo: 'school' });
  log(staffWiden.status === 403 && /Only the learner/i.test(staffWiden.data.message || ''),
    'and a teacher cannot widen who sees a child’s reflective writing');

  log(true, '--- whose work it is, before it is published ---');

  const file = await StoredFile.create({
    schoolId: school._id, key: `pf-img-${Date.now()}`, originalName: 'bridge.png',
    mimeType: 'image/png', size: 2048, data: Buffer.from('png'),
  });
  const noAlt = await call('POST', `/mastery/portfolios/${kid._id}/entries`, S, {
    title: 'My bridge model', attachments: [{ storedFileId: file._id, privacy: 'work' }],
  });
  log(noAlt.status === 400 && /screen reader/i.test(noAlt.data.message || ''),
    'an image with no description is refused at the point of adding, while they still know what it shows');

  const entry = await expect('the entry is written', call('POST', `/mastery/portfolios/${kid._id}/entries`, S, {
    title: 'My bridge model', body: 'Built from lolly sticks.', reflection: 'Next time I would test the joints first.',
    outcomeIds: [out1],
    attachments: [{ storedFileId: file._id, privacy: 'work', altText: 'A model bridge made of lolly sticks' }],
  }));
  log(entry.data.state === 'Draft', 'it starts as a draft');

  const pubNoDec = await call('PATCH', `/mastery/portfolios/${kid._id}/entries/${entry.data._id}`, S, { state: 'Published' });
  log(pubNoDec.status === 400 && pubNoDec.data.code === 'NEEDS_DECLARATION',
    'and cannot be published until the learner says whose work it is');
  log(/shows a university or an employer/i.test(pubNoDec.data.message || ''), 'with the reason that matters');

  await expect('they declare it', call('PATCH', `/mastery/portfolios/${kid._id}/entries/${entry.data._id}`, S, { declaredOwn: true, state: 'Published' }));

  const face = await StoredFile.create({
    schoolId: school._id, key: `pf-face-${Date.now()}`, originalName: 'me.jpg',
    mimeType: 'image/jpeg', size: 4096, data: Buffer.from('jpg'),
  });
  const withFace = await expect('a second entry with a photograph of her',
    call('POST', `/mastery/portfolios/${kid._id}/entries`, S, {
      title: 'Presentation day', declaredOwn: true,
      attachments: [{ storedFileId: face._id, privacy: 'shows-face', altText: 'Ayesha presenting her model' }],
    }));
  await expect('published', call('PATCH', `/mastery/portfolios/${kid._id}/entries/${withFace.data._id}`, S, { state: 'Published' }));

  log(true, '--- a shared link expires, and never carries a face ---');

  await expect('the learner shares it with staff', call('PUT', `/mastery/portfolios/${kid._id}`, S, { visibleTo: 'teachers' }));
  const teacherNow = await expect('a teacher can read it now', call('GET', `/mastery/portfolios/${kid._id}`, T));
  log(teacherNow.data.as === 'teacher', 'as staff');
  log((teacherNow.data.entries || []).length === 2, 'and sees both published entries');

  const past = await call('POST', `/mastery/portfolios/${kid._id}/share`, S, { label: 'Old', expiresOn: dayAdd(-1) });
  log(past.status === 400, 'a link cannot be made already expired');

  const share = await expect('a link is made for a university', call('POST', `/mastery/portfolios/${kid._id}/share`, S,
    { label: 'University application', days: 60 }));
  log(share.data.share.expiresOn === dayAdd(60), 'it has an end date');
  log(/stops working on/i.test(share.data.note || '') && /face or a voice/i.test(share.data.note || ''),
    'and the learner is told both what expires and what the link leaves out');

  const viaLink = await expect('somebody opens the link', call('GET', `/mastery/portfolios/${kid._id}?share=${encodeURIComponent(share.data.share.token)}`, P));
  log(viaLink.data.as === 'link', 'they get in on the link rather than on who they are');
  const presentation = (viaLink.data.entries || []).find((e) => e.title === 'Presentation day');
  log(presentation && presentation.attachments.length === 0, 'the photograph of her is not in it');
  log(presentation && /face or voice/i.test(presentation.withheld || ''),
    'and the response says it was held back rather than silently dropping it');
  const bridge = (viaLink.data.entries || []).find((e) => e.title === 'My bridge model');
  log(bridge && bridge.attachments.length === 1, 'while the model she built is');
  log(viaLink.data.portfolio.shares === undefined, 'and whoever has the link cannot see the other links she has given out');

  await expect('the link is withdrawn', call('POST', `/mastery/portfolios/${kid._id}/revoke`, S, { token: share.data.share.token }));
  const dead = await call('GET', `/mastery/portfolios/${kid._id}?share=${encodeURIComponent(share.data.share.token)}`, P);
  log(dead.status === 403 && /withdrawn/i.test(dead.data.message || ''), 'and stops working');

  log(true, '--- a comment, and no mark ---');

  const draft = await expect('a draft entry', call('POST', `/mastery/portfolios/${kid._id}/entries`, S, { title: 'Half-written thoughts' }));
  const onDraft = await call('POST', `/mastery/portfolios/${kid._id}/entries/${draft.data._id}/comment`, T, { text: 'Nice start' });
  log(onDraft.status === 400 && /unfinished/i.test(onDraft.data.message || ''),
    'a teacher cannot comment on a learner’s unfinished writing');

  const marked = await call('POST', `/mastery/portfolios/${kid._id}/entries/${entry.data._id}/comment`, T, { text: 'Good', mark: 8 });
  log(marked.status === 400 && /does not take a mark/i.test(marked.data.message || ''),
    'and cannot put a mark on a portfolio entry, which would turn it into a gradebook');

  const commented = await expect('a comment is left', call('POST', `/mastery/portfolios/${kid._id}/entries/${entry.data._id}/comment`, T,
    { text: 'The joints are the interesting part. Say more about why they failed.' }));
  log(commented.data.comments === 1, 'it is kept');

  log(true, '--- removing it: not instant, not refused ---');

  const del = await expect('the learner asks for it to be removed', call('POST', `/mastery/portfolios/${kid._id}/request-deletion`, S,
    { reason: 'I do not want this online any more.' }));
  log(del.data.dueOn === dayAdd(30), 'a date is set thirty days out');
  log(/records it must be able to produce/i.test(del.data.note || '') && /after that it is gone/i.test(del.data.note || ''),
    'and the learner is told both why it waits and that it does happen');

  const Portfolio = mongoose.model('Portfolio');
  const after = await Portfolio.findOne({ schoolId: school._id, studentId: kid._id });
  log((after.shares || []).every((s) => s.revokedAt),
    'every live link is withdrawn at once, so the request is not meaningless for the month it is pending');

  const queue = await expect('the removal queue', call('GET', '/mastery/portfolios/deletion-queue', A));
  log(Array.isArray(queue.data.due), 'and there is a queue for when the date arrives');
};
