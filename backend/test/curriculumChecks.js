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

  /* ── the book itself, as a file ──
   *
   * A chapter list says what is in the book; this is the book, so a teacher planning a paper opens
   * the pages instead of hunting for a copy. The browser uploads the file and then tells the server
   * where it went, which is why the address is checked: a client that can name any URL could point
   * the school's copy of a book at any page on the internet.
   */
  const pdfUrl = '/api/files/stored/0123456789abcdef01234567/deadbeefcafe';
  const withPdf = (await expect('a book can be recorded with its PDF attached', call('POST', '/curriculum/books', A, {
    series: `Star PDF ${stamp}`, edition: '1st', subjectId: subject._id, standard: String(cls.standard), chapters,
    pdf: { url: pdfUrl, name: 'class-8-maths.pdf', size: 2400000, pages: 212 },
  }), [201])).data.book;
  log(withPdf.pdf && withPdf.pdf.url === pdfUrl, 'and the file comes back with the book');
  log(withPdf.pdf.pages === 212 && withPdf.pdf.name === 'class-8-maths.pdf', `with its page count and name (${withPdf.pdf.pages} pages)`);
  log(!!withPdf.pdf.uploadedAt && !!withPdf.pdf.uploadedByName, `and who attached it, and when (${withPdf.pdf.uploadedByName})`);

  for (const [what, url] of [['a page on another site', 'https://not-ours.example/book.pdf'],
    ['a javascript address', 'javascript:alert(1)'],
    ['a host that only looks like the file store', 'https://res.cloudinary.com.evil.example/x.pdf']]) {
    await expect(`${what} cannot be attached as a book`, call('PUT', `/curriculum/books/${withPdf._id}`, A, { pdf: { url } }), [400]);
  }
  const stillThere = (await call('GET', `/curriculum/books/${withPdf._id}`, A)).data.book;
  log(stillThere.pdf && stillThere.pdf.url === pdfUrl, 'and a refused address leaves the real file where it was');

  const cleared = (await expect('the file can be taken off again', call('PUT', `/curriculum/books/${withPdf._id}`, A, { pdf: null }))).data.book;
  log(cleared.pdf === null, 'and the book keeps its chapters without it');
  log(cleared.chapterCount === 4, `  still four chapters (${cleared.chapterCount})`);

  const untouched = (await expect('saving without mentioning the file leaves it alone',
    call('PUT', `/curriculum/books/${withPdf._id}`, A, { pdf: { url: pdfUrl, name: 'again.pdf' } }))).data.book;
  log(untouched.pdf.name === 'again.pdf', 'and it can be replaced with another');
  const noMention = (await expect('a save that says nothing about the file', call('PUT', `/curriculum/books/${withPdf._id}`, A, { publisher: 'Changed' }))).data.book;
  log(noMention.pdf && noMention.pdf.name === 'again.pdf', 'keeps the file that was already there');

  /* ── topics, which are what match a question to a chapter ── */
  const topicBook = (await call('GET', `/curriculum/books/${made._id}`, A)).data.book;
  log((topicBook.chapters[0].topics || []).length === 2, `a chapter keeps the topics it was given (${(topicBook.chapters[0].topics || []).join(', ')})`);
  const retopped = (await expect('topics can be changed on a chapter', call('PUT', `/curriculum/books/${made._id}`, A, {
    chapters: topicBook.chapters.map((c) => (c.no === 1 ? { ...c, topics: ['fractions', 'decimals', 'number line'] } : c)),
  }))).data.book;
  log((retopped.chapters.find((c) => c.no === 1).topics || []).length === 3, 'and come back as a list of three');

  await call('DELETE', `/curriculum/books/${withPdf._id}`, A);

  /* ── why a paper comes out empty, and what it says about it ──
   *
   * A paper finds its questions by the book and chapter written on each question. A question saved
   * without those is invisible here however good it is — and for a long time no screen asked for
   * them, so every bank was full of questions no paper could ever use and the only sign of it was
   * a paper worth nought marks. The draft now says which of the three things is actually wrong.
   */
  const Item = require('../models/QuestionItem');
  const emptyBook = (await call('POST', '/curriculum/books', A, {
    series: `Empty ${stamp}`, subjectId: subject._id, standard: String(cls.standard),
    chapters: [{ no: 1, title: 'The only chapter' }],
  })).data.book;
  await call('POST', `/curriculum/books/${emptyBook._id}/activate`, A);
  await call('PUT', '/curriculum/coverage', A, { classId: cls._id, subjectId: subject._id, textbookId: emptyBook._id, chapterNo: 1, status: 'taught' });

  const bare = await expect('a paper can still be drafted with nothing in the bank for it',
    call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: emptyBook._id, chapters: [1], totalMarks: 20 }), [201]);
  log(bare.data.empty === true, 'and it comes back marked as empty');
  log(/book and chapter|question bank is empty|belongs to this book/i.test(bare.data.note || ''),
    `with a reason that names the real cause: "${String(bare.data.note || '').slice(0, 120)}…"`);
  log(bare.data.paper.totalMarks === 0, 'the paper itself is worth nothing, which is what the reason explains');

  // the bank can be asked for the books, which is what the question form needs to offer them
  const bankMeta = (await expect('the question bank screen is told about the books', call('GET', '/assess/bank/meta', A))).data;
  log(Array.isArray(bankMeta.books) && bankMeta.books.length > 0, `so a question can be put against one (${(bankMeta.books || []).length} books offered)`);
  const offered = (bankMeta.books || []).find((b) => String(b._id) === String(emptyBook._id));
  log(offered && offered.chapters.length === 1 && offered.chapters[0].title === 'The only chapter', 'each with its chapters, so the chapter can be chosen too');
  log(offered && /class /.test(offered.label), `and a label that says which class it is for ("${offered?.label}")`);

  // a question tagged to the book and chapter, and made active, does reach the paper
  const q = (await expect('a question is written for that chapter', call('POST', '/assess/bank', A, {
    kind: 'mcq', stem: 'What is 2 + 2?', marks: 2, subjectId: subject._id, textbookId: emptyBook._id, chapterNo: 1,
    options: [{ id: 'a', text: '3' }, { id: 'b', text: '4', correct: true }],
  }), [201])).data.item;
  log(String(q.textbookId) === String(emptyBook._id) && q.chapterNo === 1, 'and it keeps the book and chapter it was given');
  log(q.state === 'Draft', 'a new question starts as a draft');

  const stillEmpty = await call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: emptyBook._id, chapters: [1], totalMarks: 20 });
  log(stillEmpty.data.empty === true, 'a draft question is still not used on a paper');
  log(/draft/i.test(stillEmpty.data.note || ''), `and the reason says so: "${String(stillEmpty.data.note || '').slice(0, 110)}…"`);

  await expect('the question is made active', call('POST', `/assess/bank/${q._id}/activate`, A));
  const filled = await expect('and now the paper has something on it',
    call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: emptyBook._id, chapters: [1], totalMarks: 20 }), [201]);
  log(!filled.data.empty, 'the paper is no longer empty');
  log(filled.data.paper.questionCount > 0, `it carries ${filled.data.paper.questionCount} question(s)`);
  log(filled.data.paper.totalMarks > 0, `and is worth ${filled.data.paper.totalMarks} marks`);

  // and the same question with its book taken off disappears from papers again
  await call('PUT', `/assess/bank/${q._id}`, A, { textbookId: null, chapterNo: null });
  const lost = await call('POST', '/curriculum/papers/draft', A, { classId: cls._id, subjectId: subject._id, textbookId: emptyBook._id, chapters: [1], totalMarks: 20 });
  log(lost.data.empty === true, 'taking the book off a question hides it from papers again');
  log(/book and chapter/i.test(lost.data.note || ''), 'and the reason says exactly that');

  await Item.deleteOne({ _id: q._id });
  await expect('a teacher cannot record a book', call('POST', '/curriculum/books', T, { series: `Teacher ${stamp}`, subjectId: subject._id, standard: '1', chapters }), [403]);

  await expect('a book goes into use', call('POST', `/curriculum/books/${made._id}/activate`, A));
  const empty = (await call('POST', '/curriculum/books', A, { series: `Empty ${stamp}`, subjectId: subject._id, standard: '9', chapters: [] })).data.book;
  await expect('a book with no chapters cannot go into use', call('POST', `/curriculum/books/${empty._id}/activate`, A), [422]);
  await expect('and can be deleted while nothing uses it', call('DELETE', `/curriculum/books/${empty._id}`, A));

  /* ── reading a book's contents page, so nobody types forty chapter titles ── */
  const afaq = [
    'Contents',
    'Unit No.   Unit Name   Page No.',
    '1   Factors and Multiples   1',
    '2   Integers   20',
    '3   Ratio, Rate and Percentages   51',
    '4   Sets   70',
    '5   Patterns and Algebra   84',
    '6   Linear Expressions and Equations   102',
    '7   Surface Area and Volume   115',
    '8   Lines, Angles and Symmetry   141',
    '9   Geometrical Constructions   162',
    '10   Data Management and Probability   176',
    '    Answer Key   205',
    '    Glossary   212',
    '    Index   215',
  ].join('\n');
  const read = (await expect('a real contents page is read into chapters', call('POST', '/curriculum/books/read-contents', A, { text: afaq }))).data;
  log(read.chapters.length === 10, `all ten units were found (${read.chapters.length})`);
  log(read.chapters[0].no === 1 && read.chapters[0].title === 'Factors and Multiples', 'the first one reads correctly');
  log(read.chapters[9].no === 10 && read.chapters[9].title === 'Data Management and Probability', 'and so does the tenth');
  log(read.chapters.every((c) => c.page > 0), 'each one keeps its page number');
  log(!read.chapters.some((c) => /answer key|glossary|index/i.test(c.title)), 'the answer key, glossary and index are not treated as chapters');
  log(!read.unread.length && !read.note, 'nothing was left unread, so nothing is reported');
  log(/wrong here will be wrong on every paper/i.test(read.reminder || ''), 'and it reminds the reader to check before saving');

  const other = (await expect('other ways of printing a contents page', call('POST', '/curriculum/books/read-contents', A, {
    text: 'Unit 1: Integers\nChapter 2 — Plants ......... 21\n3. Light and Sound\n4)\tForces\t48',
  }))).data;
  log(other.chapters.length === 4, 'unit labels, dot leaders, full stops and tabs are all understood');
  log(other.chapters[1].title === 'Plants' && other.chapters[1].page === 21, 'dot leaders do not end up in the title');

  const urdu = (await expect('a contents page in Urdu numerals', call('POST', '/curriculum/books/read-contents', A, { text: '۱  ہمارا وطن   ۵\n۲  قائد اعظم   ۱۸' }))).data;
  log(urdu.chapters.length === 2 && urdu.chapters[0].no === 1, 'Urdu numerals are read as chapter numbers');
  log(urdu.chapters[0].title === 'ہمارا وطن', 'and the Urdu title is kept as it was');

  const keeps = (await expect('a title that ends in a number', call('POST', '/curriculum/books/read-contents', A, { text: '1 Numbers up to 100\n2 Shapes   14' }))).data;
  log(keeps.chapters[0].title === 'Numbers up to 100', 'a number inside the title is not mistaken for a page number');
  log(keeps.chapters[1].title === 'Shapes' && keeps.chapters[1].page === 14, 'but a page number in its own column still is one');

  const messy = (await expect('a contents page with a gap in it', call('POST', '/curriculum/books/read-contents', A, { text: '1 Alpha   4\n3 Gamma   20\nprinted in Lahore' }))).data;
  log(/chapter 2/i.test(messy.note || ''), 'a missing chapter number is pointed out');
  log((messy.unread || []).includes('printed in Lahore'), 'and a line it could not read is shown rather than guessed at');

  await expect('an empty contents page', call('POST', '/curriculum/books/read-contents', A, { text: '  ' }), [400]);
  await expect('a whole book pasted in by mistake', call('POST', '/curriculum/books/read-contents', A, { text: 'x'.repeat(40001) }), [413]);
  await expect('a teacher cannot read a contents page into a book', call('POST', '/curriculum/books/read-contents', T, { text: afaq }), [403]);

  // what was read can be saved straight onto a book
  const fromContents = (await expect('a book is recorded from the chapters that were read', call('POST', '/curriculum/books', A, {
    series: `Afaq Sun Series ${stamp}`, edition: '2026', publisher: 'Afaq', subjectId: subject._id, standard: String(cls.standard),
    chapters: read.chapters.map((c) => ({ no: c.no, title: c.title })),
  }), [201])).data.book;
  log(fromContents.chapterCount === 10, 'with all ten chapters on it');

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
