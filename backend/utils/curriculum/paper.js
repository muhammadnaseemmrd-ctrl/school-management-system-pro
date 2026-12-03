// Turning "I have taught chapters 1 to 3" into a paper (the AI roadmap's first promise).
//
// Two rules hold this together. First, only the chapters the teacher names may appear, so the selection pool is
// filtered by chapter before anything else happens — a question with no chapter on it is never eligible, because we
// cannot prove it was taught. Second, a paper that cannot be filled says so: the shortfall is reported chapter by
// chapter rather than silently handing back a shorter paper.
const crypto = require('crypto');
const { pickBlueprint } = require('../assess/engine');

// What a paper is usually made of. The teacher can change any of it.
const DEFAULT_MIX = { mcq: 20, short: 40, long: 40 };   // percent of the marks
const SECTIONS = [
  { id: 'mcq', label: 'Section A — choose the right answer', kinds: ['mcq', 'tf', 'multi'], marksEach: 1 },
  { id: 'short', label: 'Section B — short questions', kinds: ['short', 'numeric'], marksEach: 4 },
  { id: 'long', label: 'Section C — long questions', kinds: ['essay'], marksEach: 8 },
];

const cleanMix = (raw) => {
  const m = {};
  for (const s of SECTIONS) {
    const v = Number(raw?.[s.id]);
    m[s.id] = Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : DEFAULT_MIX[s.id];
  }
  const sum = SECTIONS.reduce((n, s) => n + m[s.id], 0);
  if (sum === 0) return { ...DEFAULT_MIX };
  if (sum !== 100) for (const s of SECTIONS) m[s.id] = Math.round((m[s.id] / sum) * 100);   // normalise rather than refuse
  return m;
};

// How many questions in each section, how many marks each carries, and how they spread over the chapters taught.
// A chapter with a weight set on it takes that share instead of an equal one.
//
// The section totals are made to add up to exactly what the teacher asked for, and only then are marks shared out
// inside a section. Where that does not divide evenly, some questions carry one mark more — which is what a real
// paper does ("Q1 to Q3: 9 marks, Q4: 8") rather than printing a total nobody can reach.
const planFor = ({ totalMarks, mix, chapters, weights = {} }) => {
  const m = cleanMix(mix);
  const sections = SECTIONS.map((s) => {
    const target = Math.round((totalMarks * m[s.id]) / 100);
    const count = m[s.id] > 0 ? Math.max(1, Math.round(target / s.marksEach)) : 0;
    return { ...s, count, marks: count ? target : 0 };
  });

  // make the sections add up exactly, by moving the remainder into the biggest one
  const live = sections.filter((x) => x.count > 0);
  if (live.length) {
    const diff = totalMarks - live.reduce((n, x) => n + x.marks, 0);
    if (diff) {
      const biggest = live.reduce((a, b) => (b.marks > a.marks ? b : a));
      biggest.marks = Math.max(biggest.count, biggest.marks + diff);   // never below one mark a question
    }
    const left = totalMarks - live.reduce((n, x) => n + x.marks, 0);
    if (left) live[0].marks = Math.max(live[0].count, live[0].marks + left);
  }

  const rules = [];
  for (const s of sections) {
    if (s.count < 1) continue;
    // marks per question inside this section: a base for all, one more for the first few
    const base = Math.floor(s.marks / s.count); const extra = s.marks % s.count;
    const perQuestion = Array.from({ length: s.count }, (_, i) => base + (i < extra ? 1 : 0));
    s.marksEach = perQuestion[perQuestion.length - 1];   // what most questions carry, for the printed heading
    s.marksTop = perQuestion[0];

    // share the questions across the taught chapters, biggest remainder first so the counts always add up
    const named = chapters.filter((c) => Number(weights[c]) > 0);
    const totalWeight = chapters.reduce((n, x) => n + (Number(weights[x]) || 0), 0);
    const share = named.length && totalWeight > 0
      ? chapters.map((c) => (s.count * (Number(weights[c]) || 0)) / totalWeight)
      : chapters.map(() => s.count / chapters.length);
    const floors = share.map((x) => Math.floor(x));
    let spare = s.count - floors.reduce((n, x) => n + x, 0);
    for (const o of share.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac)) {
      if (spare <= 0) break; floors[o.i] += 1; spare -= 1;
    }
    let cursor = 0;
    chapters.forEach((c, i) => {
      if (floors[i] < 1) { return; }
      const marks = perQuestion.slice(cursor, cursor + floors[i]); cursor += floors[i];
      rules.push({ id: `${s.id}:${c}`, chapterNo: c, kinds: s.kinds, count: floors[i], section: s.id, marks });
    });
  }
  return { mix: m, sections, rules };
};

// pickBlueprint matches on topic/difficulty/kind/bloom, so each rule becomes one call against a pool already
// narrowed to its chapter. That keeps the engine's deterministic selection and its honest "short" reporting.
const fill = (rules, pool, seed) => {
  const picked = []; const shortfall = [];
  for (const r of rules) {
    const forChapter = pool.filter((p) => Number(p.chapterNo) === Number(r.chapterNo) && r.kinds.includes(p.kind) && !picked.some((x) => String(x._id) === String(p._id)));
    const out = pickBlueprint([{ id: r.id, count: r.count }], forChapter, `${seed}|${r.id}`);
    out.picked.forEach((p, i) => picked.push({ ...p, _section: r.section, _marks: (r.marks && r.marks[i]) || r.marksEach || 1 }));
    const found = out.picked.length;
    if (found < r.count) shortfall.push({ section: r.section, chapterNo: r.chapterNo, kind: r.kinds.join(' or '), wanted: r.count, found });
  }
  return { picked, shortfall };
};

// One sentence a teacher can act on, rather than a table of numbers.
const shortfallSentence = (shortfall, sections) => {
  if (!shortfall.length) return '';
  const byChapter = new Map();
  for (const s of shortfall) {
    const miss = s.wanted - s.found;
    byChapter.set(s.chapterNo, (byChapter.get(s.chapterNo) || 0) + miss);
  }
  const bits = [...byChapter.entries()].sort((a, b) => a[0] - b[0]).map(([c, n]) => `${n} for chapter ${c}`);
  const total = [...byChapter.values()].reduce((n, x) => n + x, 0);
  const label = sections.filter((s) => s.count).map((s) => s.label.replace(/^Section [A-C] — /, '')).join(', ');
  return `The question bank was ${total} question${total === 1 ? '' : 's'} short: ${bits.join(', ')}. Add them to the bank, or let the writing assistant draft them for a colleague to check, and draw the paper again. Sections in this paper: ${label}.`;
};

const seedOf = () => crypto.randomBytes(8).toString('hex');

module.exports = { DEFAULT_MIX, SECTIONS, cleanMix, planFor, fill, shortfallSentence, seedOf };
