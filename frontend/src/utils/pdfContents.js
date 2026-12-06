// Read the text off the front of a PDF, in the browser.
//
// A school should not type forty chapter titles out of a book it already has as a file. The server
// already knows how to turn a contents page into numbered chapters (POST /curriculum/books/read-contents);
// what was missing was a way to get the words out of the PDF without making someone select and copy
// them. That happens here rather than on the server for three reasons: the reading is the slow part
// and the serverless function has sixty seconds for everything; the upload limit is about four
// megabytes and a scanned textbook is far larger, so the browser can read a file it would never be
// able to send; and pdf.js is a large library that only this one screen needs, so it is fetched the
// first time somebody actually uses it and never on an ordinary page load.
//
// Only the first pages are read. A contents page is at the front, and pulling the text of a
// four-hundred-page book to find it would lock the tab up for a minute to no purpose.

const FRONT_PAGES = 12;

let pdfjs = null;
const lib = async () => {
  if (!pdfjs) {
    const m = await import('pdfjs-dist');
    // The worker ships with the library; Vite rewrites this to the built file's own URL.
    m.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs = m;
  }
  return pdfjs;
};

// Group a page's text pieces into lines by their position, so "3   Squares and Square Roots   41"
// comes back as one line. pdf.js hands back each run of characters separately, and a contents page
// read without this is a column of numbers followed by a column of titles — which no parser can pair
// back up.
//
// The gaps between the pieces have to survive too. The parser treats a page number as a page number
// only when it stands in its own column — a run of spaces or a tab in front of it — because a single
// space means it belongs to the title, as in "Numbers up to 100". Joining every piece with one space
// threw that away and turned "1  Rational Numbers  1" into a chapter called "Rational Numbers 1".
// So a wide gap on the page is written out as a tab, and a narrow one as a single space.
const COLUMN_GAP = 8;   // points; wider than any word space, narrower than any real column

const pageLines = (items) => {
  const rows = new Map();
  for (const it of items) {
    const text = typeof it.str === 'string' ? it.str : '';
    if (!text.trim()) continue;
    const y = Math.round((it.transform?.[5] ?? 0) / 3);     // a third of a point: tolerant of tiny drift
    const x = it.transform?.[4] ?? 0;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x, end: x + (Number(it.width) || 0), text });
  }
  const line = (parts) => {
    parts.sort((a, b) => a.x - b.x);
    let out = '';
    let prevEnd = null;
    for (const p of parts) {
      const piece = p.text.replace(/\s+/g, ' ');
      if (prevEnd === null) out = piece.trimStart();
      else if (p.x - prevEnd >= COLUMN_GAP) out += `\t${piece.trim()}`;
      else out += /\s$/.test(out) || /^\s/.test(piece) ? piece : ` ${piece}`;
      prevEnd = p.end;
    }
    return out.replace(/[ ]{2,}/g, ' ').trim();
  };
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])                            // PDF y grows upward, so top of page first
    .map(([, parts]) => line(parts))
    .filter(Boolean);
};

// Returns { text, pages, read } — the text of the front of the book, how many pages the book has,
// and how many of them were read. Throws with a plain message the screen can show.
export async function readPdfFront(file, { maxPages = FRONT_PAGES } = {}) {
  let pdfjsLib;
  try { pdfjsLib = await lib(); } catch { throw new Error('Could not load the PDF reader. Check your connection and try again.'); }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    doc = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, disableAutoFetch: true }).promise;
  } catch (e) {
    throw new Error(/password/i.test(e?.message || '') ? 'That PDF is password protected, so its contents page cannot be read.' : 'That file could not be read as a PDF.');
  }

  const read = Math.min(doc.numPages, maxPages);
  const out = [];
  for (let n = 1; n <= read; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    out.push(...pageLines(content.items));
    page.cleanup();
  }
  const text = out.join('\n');
  const pages = doc.numPages;
  try { await doc.destroy(); } catch { /* nothing to do */ }

  // A scan with no text layer reads as a handful of stray characters. Saying so is more use than
  // handing the parser nothing and letting it report that it found no chapters.
  if (text.replace(/\s/g, '').length < 40) {
    throw new Error('This PDF has no text in it — it is probably a scan. Type the chapters in, or paste the contents page from somewhere else.');
  }
  return { text, pages, read };
}

// Some books have no contents page at all. A key book, or any book of solved exercises, opens
// straight onto "Unit 1 Sets · Exercise 1.1" — so reading the front of it finds the exercise
// numbers and offers them as chapters, which is how a school ends up with "2. How many subsets can
// be made out of the following sets?" as the name of its second chapter.
//
// The structure is still in the book, just not at the front: every unit announces itself where it
// begins. So when the contents page comes to nothing, the whole book is walked for those headings.
// It is slower, which is why it is the fallback and not the first thing tried.
const UNIT_HEADING = /^\s*(?:unit|chapter|باب|یونٹ)\s*[.#]?\s*(\d{1,2})\b[\t .:\u2013\u2014-]*(.*)$/i;
const SCAN_LIMIT = 600;

export async function scanUnitHeadings(file, { onProgress } = {}) {
  const pdfjsLib = await lib();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, disableAutoFetch: true }).promise;
  const pages = doc.numPages;
  const read = Math.min(pages, SCAN_LIMIT);
  const found = new Map();
  for (let n = 1; n <= read; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    for (const line of pageLines(content.items)) {
      const m = UNIT_HEADING.exec(line);
      if (!m) continue;
      const no = Number(m[1]);
      // The heading's own line carries the title; a running header repeats it, so the first wins.
      const title = String(m[2] || '').replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
      if (!title || title.length > 70 || found.has(no)) continue;
      found.set(no, { no, title, page: n });
    }
    page.cleanup();
    if (onProgress && n % 20 === 0) onProgress(n, read);
  }
  try { await doc.destroy(); } catch { /* nothing to do */ }
  const units = [...found.values()].sort((a, b) => a.no - b.no);
  return { units, pages, read };
}

export { FRONT_PAGES };
