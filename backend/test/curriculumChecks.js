// Books, chapters, what was taught, and a term paper built from only that.
//
// The point of these checks is the rule the public page promises: a chapter nobody has taught cannot reach a paper.

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher;
  const subject = ((await call('GET', '/subjects', A)).data.subjects || [])[0];
  const cls = ((await call('GET', '/classes', A)).data.classes || [])[0];
  if (!subject || !cls) { log(false, 'there is a class and a subject to work with'); return; }
  const stamp = Date.now().toString(36);

  /* ── a book with chapters ── */
  const meta = (await expect('the paper screens can draw themselves', call('GET', '/curriculum/meta', A))).data;
  log(meta.sections.length === 3 && meta.defaultMix.mcq > 0, 'with sections and a default mix');

  const chapters = [1, 2, 3, 4].map((n) => ({ no: n, title: `Chapter ${n} of the test book`, topics: [`topic ${n}a`, `topic ${n}b`] }));
  const made = (await expect('an administrator records a book series', call('POST', '/curriculum/books', A, {
    series: `Star Edition ${stamp}`, edition: '12th', publisher: 'Test Publisher', subjectId: subject._id, standard: String(cls.standard), chapters,
  }), [201])).data.book;
  log(made.chapterCount === 4, 'with its four chapters');
  log(made.state === 'Draft', 'and it starts as a draft');
  log(made.label.includes('12th'), 'and its label names the edition');

  await expect('a book with no series name', call('POST', '/curriculum/books', A, { series: '', subjectId: subject._id, standard: '1', chapters }), [400]);
  await expect('a chapter listed twice', call('POST', '/curriculum/books', A, { series: `Dup ${stamp}`, subjectId: subject._id, standard: '1', chapters: [{ no: 1, title: 'One' }, { no: 1, title: 'Again' }] }), [400]);
  await expect('a chapter with no title', call('POST', '/curriculum/books', A, { series: `Untitled ${stamp}`, subjectId: subject._id, standard: '1', chapters: [{ no: 1, title: '' }] }), [400]);
  await expect('the same series and edition twice', call('POST', '/curriculum/books', A, { series: `Star Edition ${stamp}`, edition: '12th', subjectId: subject._id, standard: String(cls.standard), chapters }), [409]);
  await expect('a teacher cannot record a book', call('POST', '/curriculum/books', T, { series: `Teacher ${stamp}`, subjectId: subject._id, standard: '1', chapters }), [403]);

  await expect('a book goes into use', call('POST', `/curriculum/books/${made._id}/activate`, A));
  const empty = (await call('POST', '/curriculum/books', A, { series: `Empty ${stamp}`, subjectId: subject._id, standard: '9', chapters: [] })).data.book;
  await expect('a book with no chapters cannot go into use', call('POST', `/curriculum/books/${empty._id}/activate`, A), [422]);
  await expect('and can be deleted while nothing uses it', call('DELETE', `/curriculum/books/${empty._id}`, A));

  /* ── questions tagged to chapters ── */
  const mk = async (chapterNo, kind, n) => {
    const out = [];
    for (let i = 0; i < n; i += 1) {
      const body = kind === 'mcq'
        ? { kind: 'mcq', stem: `Ch${chapterNo} choice ${i} ${stamp}`, marks: 1, options: [{ text: 'right', correct: true }, { text: 'wrong a' }, { text: 'wrong b' }] }
        : kind === 'short'
          ? { kind: 'short', stem: `Ch${chapterNo} short ${i} ${stamp}`, marks: 4, accepted: ['an answer'] }
          : { kind: 'essay', stem: `Ch${chapterNo} long ${i} ${stamp}`, marks: 8 };
      const r = await call('POST', '/assess/bank', A, { ...body, subjectId: subject._id, textbookId: made._id, chapterNo });
      if (r.status === 201) { await call('POST', `/assess/bank/${r.data.item._id}/activate`, A); out.push(r.data.item); }
    }
    return out;
  };
  const q1 = await mk(1, 'mcq', 6);
  log(q1.length === 6 && Number(q1[0].chapterNo) === 1, 'a question can be tagged to a book and chapter');
  await mk(2, 'mcq', 6); await mk(3, 'mcq', 6);
  await mk(1, 'short', 3); await mk(2, 'short', 3); await mk(3, 'short', 3);
  await mk(1, 'essay', 2); await mk(2, 'essay', 2); await mk(3, 'essay', 2);
  await mk(4, 'mcq', 4);   // chapter 4 has questions but will never be taught

  const found = (await call('GET', `/assess/bank?textbookId=${made._id}&chapterNo=1`, A)).data;
  log((found.items || []).length >= 6, 'and the bank can be asked for one chapter at a time');

  /* ── what the class was actually taught ── */
  const cov0 = (await expect('the chapters show how far the class has reached', call('GET', `/curriculum/coverage?classId=${cls._id}&subjectId=${subject._id}&textbookId=${made._id}`, A))).data;
  log(cov0.chapters.length === 4 && cov0.chapters.every((c) => c.status === 'planned'), 'nothing is taught to begin with');
  log(cov0.chapters[0].questionsInBank >= 6, 'and it says how many questions each chapter has in the bank');
  log(cov0.taught.length === 0, 'so nothing is available for a paper yet');

  for (const n of [1, 2, 3]) await expect(`chapter ${n} is marked taught`, call('PUT', '/curriculum/coverage', A, { classId: cls._id, subjectId: subject._id, textbookId: made._id, chapterNo: n, status: 'taught' }));
  await expect('a chapter the book does not have', call('PUT', '/curriculum/coverage', A, { classId: cls._id, subjectId: subject._id, textbookId: made._id, chapterNo: 99, status: 'taught' }), [404]);
  const cov1 = (await call('GET', `/curriculum/coverage?classId=${cls._id}&subjectId=${subject._id}&textbookId=${made._id}`, A)).data;
  log(cov1.taught.join(',') === '1,2,3', 'three chapters are now taught, the fourth is not');

  /* ── the paper ── */
  const draft = (await expect('a paper is drafted from the taught chapters', call('POST', '/curriculum/papers/draft', A, {
    classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [1, 2, 3], totalMarks: 50, term: 'First term',
  }), [201])).data;
  const paper = draft.paper;
  log(paper.state === 'Draft', 'it arrives as a draft, not as a finished paper');
  log(paper.askedMarks === 50, 'it remembers the teacher asked for 50 marks');
  log(paper.items.length > 0, `it placed ${paper.items.length} questions`);
  log(paper.items.every((i) => [1, 2, 3].includes(Number(i.chapterNo))), 'every question comes from a chapter that was taught');
  log(!paper.items.some((i) => Number(i.chapterNo) === 4), 'and not one from the chapter nobody taught, even though the bank has some');
  log(new Set(paper.items.map((i) => Number(i.chapterNo))).size === 3, 'the questions are spread over all three chapters');
  log(paper.items.every((i) => i.section), 'each question knows which part of the paper it is in');
  log(draft.plan.sections.reduce((n, s) => n + s.marks, 0) === 50, 'the plan adds up to exactly the 50 marks asked for');

  /* ── the rule the public page promises ── */
  const untaught = await expect('a paper cannot ask for a chapter nobody has taught', call('POST', '/curriculum/papers/draft', A, {
    classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [1, 4], totalMarks: 20,
  }), [422]);
  log(untaught.data.code === 'NOT_TAUGHT' && (untaught.data.chapters || []).includes(4), 'and it says exactly which chapter it refused and why');
  await expect('a chapter the book does not have at all', call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [77], totalMarks: 20 }), [404]);
  await expect('no chapters at all', call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [], totalMarks: 20 }), [400]);
  await expect('a paper worth two marks', call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [1], totalMarks: 2 }), [400]);

  /* ── an honest shortfall rather than a quietly shorter paper ── */
  const big = (await expect('a paper far bigger than the bank can fill', call('POST', '/curriculum/papers/draft', A, {
    classId: cls._id, subjectId: subject._id, textbookId: made._id, chapters: [1, 2, 3], totalMarks: 400,
  }), [201])).data;
  log(big.paper.shortfall.length > 0, 'it reports what it could not fill');
  log(/short/i.test(big.note) && /chapter/i.test(big.note), 'in a sentence a teacher can act on');
  log(big.paper.totalMarks < big.paper.askedMarks, 'and the real total is lower than what was asked, not pretended');

  /* ── the teacher's review ── */
  const one = paper.items[0];
  const swapped = (await expect('a question can be swapped for another from the same chapter', call('POST', `/curriculum/papers/${paper._id}/swap`, A, { ref: one.ref }))).data.paper;
  const now = swapped.items.find((i) => i.section === one.section && Number(i.chapterNo) === Number(one.chapterNo));
  log(String(now.ref) !== String(one.ref), 'and it really is a different question');
  log(swapped.totalMarks === paper.totalMarks, 'with the marks unchanged');

  const ch4 = (await call('GET', `/assess/bank?textbookId=${made._id}&chapterNo=4`, A)).data.items[0];
  const refused = await expect('a question from an untaught chapter cannot be put on the paper by hand', call('POST', `/curriculum/papers/${paper._id}/swap`, A, { ref: swapped.items[1].ref, with: ch4._id }), [422]);
  log(/chapter 4/i.test(refused.data.message || ''), 'and the refusal names the chapter');
  await expect('a question already on the paper cannot be added twice', call('POST', `/curriculum/papers/${paper._id}/swap`, A, { ref: swapped.items[1].ref, with: swapped.items[2].ref }), [409]);

  const dropped = (await expect('a question can be removed', call('POST', `/curriculum/papers/${paper._id}/swap`, A, { ref: swapped.items[2].ref, drop: true }))).data;
  log(dropped.paper.items.length === swapped.items.length - 1, 'and the paper is one question shorter');
  log(/marks/i.test(dropped.note), 'and it says the total no longer matches what was asked');

  const redrawn = (await expect('the whole paper can be drawn again', call('POST', `/curriculum/papers/${paper._id}/redraw`, A))).data.paper;
  log(redrawn.items.every((i) => [1, 2, 3].includes(Number(i.chapterNo))), 'still only from the taught chapters');
  log(redrawn.totalMarks === 50, 'and back to the 50 marks asked for');

  /* ── approve and print ── */
  await expect('a paper cannot be printed before it is approved', call('GET', `/curriculum/papers/${paper._id}/print`, A), [422]);
  const ok = (await expect('the teacher approves the paper', call('POST', `/curriculum/papers/${paper._id}/approve`, A))).data.paper;
  log(ok.state === 'Approved' && !!ok.approvedByName, 'and it records who approved it');
  await expect('approving twice', call('POST', `/curriculum/papers/${paper._id}/approve`, A), [409]);
  await expect('an approved paper cannot be quietly changed', call('POST', `/curriculum/papers/${paper._id}/swap`, A, { ref: ok.items[0].ref, drop: true }), [422]);

  const printed = (await expect('the approved paper can be printed', call('GET', `/curriculum/papers/${paper._id}/print`, A))).data;
  log(!!printed.header.schoolName && printed.header.totalMarks === ok.totalMarks, 'the sheet carries the school and the total');
  log(printed.sections.length > 0 && printed.sections.every((s) => s.questions.length), 'with its sections filled');
  const flat = JSON.stringify(printed);
  log(!/"correct"/.test(flat), 'and the answers never leave the server with the question paper');
  log(printed.sections.every((s) => s.questions.every((q) => q.marks > 0)), 'every question shows its marks');

  const bad = await expect('a paper withdrawn without a reason', call('POST', `/curriculum/papers/${paper._id}/withdraw`, A, { reason: '' }), [400]);
  log(/why/i.test(bad.data.message || ''), 'and it asks why');

  /* ── a chapter in use keeps its number ── */
  await expect('a chapter with questions on it cannot be dropped from the book', call('PUT', `/curriculum/books/${made._id}`, A, { chapters: [{ no: 1, title: 'Only one left' }] }), [409]);

  /* ── nobody else may see it ── */
  await expect('a parent cannot read the papers', call('GET', '/curriculum/papers', tokens.parent), [403]);
  await expect('a student cannot read the papers', call('GET', '/curriculum/papers', tokens.student), [403]);
  await expect('a student cannot see the books', call('GET', '/curriculum/books', tokens.student), [403]);
};
