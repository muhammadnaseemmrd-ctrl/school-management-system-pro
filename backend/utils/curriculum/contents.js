// Reading a book's contents page into a list of chapters.
//
// Every publisher lays a contents page out differently, and a school should not have to type forty chapter titles by
// hand. So this takes whatever was copied out of the book — a PDF's contents page, a scanned list retyped, a
// publisher's website — and works out the numbered chapters.
//
// It is deliberately conservative. A line it cannot read confidently is handed back as "not understood" rather than
// guessed at, because a wrong chapter number is worse than a missing one: papers are built on these numbers.
//
// Shapes it handles, all seen in Pakistani textbooks:
//
//   1  Factors and Multiples            1        (Afaq Sun Series: number, name, page)
//   Unit 1: Integers
//   Chapter 3 — Ratio, Rate and Percentages .......... 51
//   4. Sets
//   ۵  جمع اور تفریق                     ۸۴        (Urdu numerals)
//
// What it throws away: the heading row, page furniture, and the tail matter every book has — answer keys, glossaries,
// indexes — which carry no unit number and are not chapters anybody teaches.

const EASTERN = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
const latin = (s) => String(s || '').replace(/[٠-٩۰-۹]/g, (c) => EASTERN[c] || c);

// Lines that are never a chapter, whatever else is on them.
const FURNITURE = /^(contents?|table of contents|index|glossary|answer\s*keys?|answers?|appendix|preface|foreword|acknowledg(e)?ments?|introduction to the (book|series)|unit\s*no\.?|chapter\s*no\.?|unit name|chapter name|page\s*no\.?|teacher'?s? notes?|scope and sequence|فہرست|اشاریہ|جوابات)\b/i;

const ROMAN = /^[ivxlcdm]+$/i;
const tidy = (s) => String(s || '')
  .replace(/[‏‎­]/g, '')      // direction marks and soft hyphens that survive a copy
  .replace(/[.․‥…_\-–—]{3,}/g, ' ')  // dot and dash leaders
  .replace(/\s+/g, ' ')
  .trim();

// An exercise, not a chapter. Numbered exercise items read exactly like a contents line — "2. How
// many subsets can be made out of the following sets?" is a number followed by words — so a book
// with no contents page at the front, a key book or a book of solved exercises above all, used to
// come back with its first eight questions listed as its first eight chapters. A chapter title is
// short and is not a sentence; these are long, and they ask or introduce something.
const READS_LIKE_A_QUESTION = (t) => {
  if (t.length > 70) return true;                                  // chapter titles are short
  if (/[?:;]$/.test(t)) return true;                               // a question, or a line that introduces a list
  if (/^(find|write|solve|prove|show|state|verify|evaluate|simplify|calculate|draw|how many|what|which|if|given|let|complete|choose|fill|match|convert|express|define the following|identify)\b/i.test(t)) return true;
  if (/\bfollowing\b/i.test(t)) return true;                       // "…of the following sets"
  return false;
};

// A title that is really just a number, a page reference or punctuation is not a title.
const looksLikeTitle = (s) => {
  const t = tidy(s);
  if (t.length < 2 || t.length > 160) return false;
  if (/^[\d\s.,:;()\-–—]+$/.test(latin(t))) return false;
  if (ROMAN.test(t)) return false;
  if (READS_LIKE_A_QUESTION(t)) return false;
  return /[\p{L}]/u.test(t);
};

// The unit number and everything after it. The page number is pulled off separately below, because telling a page
// number from a number that belongs in the title ("Numbers up to 100") cannot be done by a single expression.
const PATTERNS = [
  // "Unit 1: Integers"  /  "Chapter 3 - Ratio"  /  "Lesson 2 Sets"
  { id: 'labelled', re: /^(?:unit|chapter|lesson|ch|باب|سبق|یونٹ)\s*[.#]?\s*(\d{1,3})\s*[:.\-–—)]?\s*(.+)$/i },
  // "1. Factors and Multiples"  /  "1 Integers"  /  "1) Sets"
  { id: 'leading', re: /^(\d{1,3})\s*[.)\-–—:]?\s+(.+)$/ },
];

// A contents page is a table, so the page number sits in its own column — which survives a copy as a tab or a run of
// spaces. A single space before a number means it is part of the title, as in "Numbers up to 100". Getting this
// wrong in the other direction would be much worse: the page number is shown and then forgotten, while the title is
// what a teacher reads for the rest of the year.
const PAGE_IN_ITS_OWN_COLUMN = /^(.*?)(?:\t+|\u00a0{2,}| {2,})(\d{1,4})$/;
const splitPage = (rest) => {
  const m = PAGE_IN_ITS_OWN_COLUMN.exec(rest);
  if (!m) return { title: rest, page: null };
  const page = Number(m[2]);
  if (!(page > 0 && page < 2000)) return { title: rest, page: null };
  return { title: m[1], page };
};

// One line in, one chapter out — or nothing, if the line is not a chapter.
function readLine(raw) {
  // deliberately NOT tidy()'d here: tidy collapses runs of spaces, and those runs are the column boundary that tells
  // a page number from a number inside the title.
  const line = latin(String(raw || '')).replace(/[\u200f\u200e\u00ad]/g, '').replace(/[.\u2024\u2025\u2026_]{3,}/g, '  ').replace(/\s+$/, '').replace(/^\s+/, '');
  if (!line) return null;
  if (FURNITURE.test(line)) return null;

  for (const p of PATTERNS) {
    const m = p.re.exec(line);
    if (!m) continue;
    const no = Number(m[1]);
    if (!Number.isInteger(no) || no < 1 || no > 200) continue;

    const split = splitPage(m[2]);
    const title = tidy(split.title);
    if (!looksLikeTitle(title)) continue;
    if (FURNITURE.test(title)) return null;   // "1 Answer Key 205" is still not a chapter

    return { no, title, page: split.page };
  }
  return null;
}

// The whole contents page. Returns the chapters it is sure of, the lines it could not read, and what it noticed.
function parseContents(text) {
  const lines = String(text || '').split(/\r?\n/);
  const found = [];
  const unread = [];

  for (const raw of lines) {
    const line = tidy(latin(raw));
    if (!line) continue;
    const got = readLine(raw);
    if (got) { found.push(got); continue; }
    if (FURNITURE.test(line)) continue;              // furniture is skipped silently, not reported as a failure
    if (/^\d{1,4}$/.test(line)) continue;            // a stray page number on its own line
    if (line.length < 3) continue;
    unread.push(line.slice(0, 120));
  }

  // Two rows claiming the same unit number means the page was read wrongly — keep the first, report the rest.
  const byNo = new Map();
  const duplicates = [];
  for (const c of found) {
    if (byNo.has(c.no)) { duplicates.push(c); continue; }
    byNo.set(c.no, c);
  }
  const chapters = [...byNo.values()].sort((a, b) => a.no - b.no);

  const numbers = chapters.map((c) => c.no);
  const gaps = [];
  for (let n = 1; n <= (numbers[numbers.length - 1] || 0); n += 1) if (!byNo.has(n)) gaps.push(n);

  const notes = [];
  if (!chapters.length) notes.push('No numbered chapters were found. Check that the unit numbers were copied along with the names.');
  if (gaps.length) notes.push(`Nothing was found for chapter ${gaps.join(', ')}. Add ${gaps.length === 1 ? 'it' : 'them'} by hand if the book has ${gaps.length === 1 ? 'it' : 'them'}.`);
  if (duplicates.length) notes.push(`Chapter ${[...new Set(duplicates.map((d) => d.no))].join(', ')} appeared more than once, so only the first was kept.`);
  if (unread.length) notes.push(`${unread.length} line${unread.length === 1 ? '' : 's'} could not be read and ${unread.length === 1 ? 'was' : 'were'} left out.`);

  return {
    chapters: chapters.map((c) => ({ no: c.no, title: c.title, page: c.page })),
    unread: unread.slice(0, 20),
    gaps,
    duplicates: duplicates.map((d) => d.no),
    note: notes.join(' '),
  };
}

module.exports = { parseContents, readLine, latin, tidy, looksLikeTitle, FURNITURE };
