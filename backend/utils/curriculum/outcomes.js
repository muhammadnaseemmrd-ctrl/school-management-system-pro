// Working with an outcome tree, and the two questions it exists to answer.
//
// The questions are "what have we not taught?" and "what have we taught twice?". Both need the
// tree, the tagging on lessons, and what a class has actually covered, and neither is answerable
// from any one of those alone — which is why this sits above all three rather than inside any.
const CurFramework = require('../../models/CurFramework');
const CurOutcome = require('../../models/CurOutcome');
const CurLink = require('../../models/CurLink');
const Lesson = require('../../models/Lesson');
const ChapterCoverage = require('../../models/ChapterCoverage');

const { UNMEASURABLE } = CurOutcome;

const sid = (v) => (v == null ? '' : String(v));

// ── writing an outcome ──────────────────────────────────────────────────────

// The first word of a statement, lowercased, with "be able to" and "students will" stripped —
// because that is how outcomes are actually written and the verb is what matters.
const verbOf = (statement) => {
  const s = String(statement || '').toLowerCase().trim()
    .replace(/^(the\s+)?(student|learner|pupil|candidate)s?\s+(will|should|can|must)\s+(be\s+able\s+to\s+)?/, '')
    .replace(/^(will|should|can|must)\s+(be\s+able\s+to\s+)?/, '')
    .replace(/^to\s+/, '');
  const m = s.match(/^([a-z][a-z-]*)/);
  return m ? m[1] : '';
};

// Measurable unless the verb is one of the handful that cannot be observed. "be aware" and
// "be familiar" are two words, so they are matched against the opening of the statement.
const isMeasurable = (statement, verb) => {
  const v = verb || verbOf(statement);
  const opening = String(statement || '').toLowerCase().replace(/^(the\s+)?(student|learner|pupil|candidate)s?\s+(will|should|can|must)\s+/, '');
  if (UNMEASURABLE.some((u) => u.includes(' ') && opening.startsWith(u))) return false;
  return !UNMEASURABLE.includes(v);
};

const bloomOf = (verb) => {
  const table = CurOutcome.MEASURABLE;
  for (const level of Object.keys(table)) if (table[level].includes(verb)) return level;
  return '';
};

// Everything an outcome needs derived before it is saved: its verb, whether it can be assessed,
// its Bloom level, and its place in the tree. Called by the controller on create and on update,
// so the two cannot drift apart.
const place = async (doc, parentId) => {
  const verb = doc.verb || verbOf(doc.statement);
  doc.verb = verb;
  doc.measurable = isMeasurable(doc.statement, verb);
  doc.bloom = doc.bloom || bloomOf(verb);
  if (!parentId) { doc.parentId = null; doc.path = []; doc.depth = 0; return doc; }
  const parent = await CurOutcome.findById(parentId);
  if (!parent) { const e = new Error('That parent outcome does not exist.'); e.status = 400; throw e; }
  if (sid(parent.frameworkId) !== sid(doc.frameworkId)) {
    const e = new Error('An outcome cannot sit under a parent from a different framework.'); e.status = 400; throw e;
  }
  if (doc._id && (parent.path || []).map(sid).includes(sid(doc._id))) {
    const e = new Error('That would put the outcome inside itself.'); e.status = 400; throw e;
  }
  if (doc._id && sid(parent._id) === sid(doc._id)) {
    const e = new Error('An outcome cannot be its own parent.'); e.status = 400; throw e;
  }
  doc.parentId = parent._id;
  doc.path = [...(parent.path || []), parent._id];
  doc.depth = doc.path.length;
  return doc;
};

// Moving a branch moves everything under it, so every descendant's path is rewritten. Done here
// rather than left to the caller, because a stale path makes "everything under this strand" wrong
// and nothing would say so.
const reparent = async (outcome, newParentId) => {
  const before = (outcome.path || []).map(sid);
  await place(outcome, newParentId);
  await outcome.save();
  const kids = await CurOutcome.find({ frameworkId: outcome.frameworkId });
  const under = kids.filter((k) => (k.path || []).map(sid).includes(sid(outcome._id)));
  for (const k of under) {
    const tail = (k.path || []).map(sid).slice(before.length + 1);   // below the moved outcome
    k.path = [...(outcome.path || []), outcome._id, ...tail];
    k.depth = k.path.length;
    await k.save();
  }
  return under.length;
};

// ── reading the tree ────────────────────────────────────────────────────────

const treeOf = async (frameworkId, { includeRetired = false } = {}) => {
  const q = { frameworkId };
  if (!includeRetired) q.retired = false;
  const all = await CurOutcome.find(q);
  const byId = new Map(all.map((o) => [sid(o._id), { ...(o.toObject ? o.toObject() : o), children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(sid(node.parentId)) : null;
    if (parent) parent.children.push(node); else roots.push(node);
  }
  const sort = (list) => {
    list.sort((a, b) => (a.position - b.position) || String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
    list.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
};

const leavesOf = (roots) => {
  const out = [];
  const walk = (n) => { if (!n.children.length) out.push(n); else n.children.forEach(walk); };
  roots.forEach(walk);
  return out;
};

// ── the two questions ───────────────────────────────────────────────────────

// What has been planned against each outcome, and therefore what has not been planned at all and
// what has been planned many times over.
//
// "Taught twice" is deliberately not called a fault. Revisiting an outcome is how anything is
// learned; teaching it in two subjects that do not know about each other is not. So the report
// gives the count and which classes, and leaves the judgement to the person reading it.
const coverage = async (schoolId, frameworkId, { classId = null, academicYear = '' } = {}) => {
  const roots = await treeOf(frameworkId);
  const leaves = leavesOf(roots);
  const lq = { schoolId, state: { $in: ['Approved', 'Submitted'] } };
  if (classId) lq.classId = classId;
  const lessons = (await Lesson.find(lq)).filter((l) => !l.isTemplate);

  const hits = new Map();   // outcomeId -> [{ lessonId, title, classId, onDate }]
  for (const l of lessons) {
    for (const oid of (l.outcomeIds || []).map(sid)) {
      if (!hits.has(oid)) hits.set(oid, []);
      hits.get(oid).push({ lessonId: sid(l._id), title: l.title, classId: sid(l.classId), onDate: l.onDate, state: l.state });
    }
  }

  const rows = leaves.map((o) => {
    const planned = hits.get(sid(o._id)) || [];
    const classes = [...new Set(planned.map((p) => p.classId).filter(Boolean))];
    return {
      outcomeId: sid(o._id),
      code: o.code,
      statement: o.statement,
      grade: o.grade,
      subject: o.subject,
      measurable: o.measurable !== false,
      plannedCount: planned.length,
      classes,
      planned: planned.slice(0, 8),
    };
  });

  return {
    frameworkId: sid(frameworkId),
    outcomes: rows.length,
    gaps: rows.filter((r) => r.plannedCount === 0),
    overlaps: rows.filter((r) => r.classes.length > 1),
    unmeasurable: rows.filter((r) => !r.measurable),
    rows,
  };
};

// Whether a scheme of work is running to time: outcomes planned for a date that has passed, with
// nothing recorded as covered. Reads ChapterCoverage, because that is where a teacher says what
// actually happened rather than what was planned.
const pacing = async (schoolId, classId, today) => {
  const lessons = (await Lesson.find({ schoolId, classId })).filter((l) => !l.isTemplate && l.onDate);
  const covered = await ChapterCoverage.find({ schoolId, classId });
  const done = new Set(covered.filter((c) => c.status === 'Covered').map((c) => `${sid(c.textbookId)}:${c.chapterNo}`));
  const late = [];
  const ahead = [];
  for (const l of lessons) {
    const key = `${sid(l.textbookId)}:${l.chapterNo}`;
    const isDone = l.textbookId && l.chapterNo ? done.has(key) : null;
    if (l.onDate < today && isDone === false) late.push({ lessonId: sid(l._id), title: l.title, onDate: l.onDate, chapterNo: l.chapterNo });
    if (l.onDate > today && isDone === true) ahead.push({ lessonId: sid(l._id), title: l.title, onDate: l.onDate, chapterNo: l.chapterNo });
  }
  return { today, planned: lessons.length, late, ahead, untracked: lessons.filter((l) => !l.textbookId || !l.chapterNo).length };
};

// Prerequisites, as a graph with its cycles named. A cycle is a real authoring mistake — A before
// B before A cannot be scheduled — so it is reported rather than silently traversed.
const prerequisites = async (schoolId, frameworkId) => {
  const links = await CurLink.find({ schoolId, relation: 'requires' });
  const outcomes = await CurOutcome.find({ frameworkId });
  const mine = new Set(outcomes.map((o) => sid(o._id)));
  const edges = links
    .filter((l) => mine.has(sid(l.fromOutcomeId)) && mine.has(sid(l.toOutcomeId)))
    .map((l) => ({ from: sid(l.fromOutcomeId), to: sid(l.toOutcomeId) }));

  const next = new Map();
  for (const e of edges) { if (!next.has(e.from)) next.set(e.from, []); next.get(e.from).push(e.to); }

  const cycles = [];
  const colour = new Map();
  const stack = [];
  const walk = (n) => {
    colour.set(n, 'grey'); stack.push(n);
    for (const m of (next.get(n) || [])) {
      if (colour.get(m) === 'grey') cycles.push([...stack.slice(stack.indexOf(m)), m]);
      else if (!colour.get(m)) walk(m);
    }
    stack.pop(); colour.set(n, 'black');
  };
  for (const n of next.keys()) if (!colour.get(n)) walk(n);

  // A teaching order, where one exists. Kahn's algorithm; anything left over is in a cycle.
  const indeg = new Map([...mine].map((n) => [n, 0]));
  for (const e of edges) indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
  const queue = [...indeg.entries()].filter(([, d]) => d === 0).map(([n]) => n).sort();
  const order = [];
  while (queue.length) {
    const n = queue.shift(); order.push(n);
    for (const m of (next.get(n) || [])) {
      indeg.set(m, indeg.get(m) - 1);
      if (indeg.get(m) === 0) queue.push(m);
    }
  }
  return { edges, cycles, order, orderComplete: order.length === mine.size };
};

// Which outcomes of one framework a school's own scheme already maps to, and which it misses.
// This is the accreditation question, and the answer has to show partial links as partial.
const crosswalk = async (schoolId, fromFrameworkId, toFrameworkId) => {
  const links = await CurLink.find({ schoolId, relation: { $in: ['equivalent', 'serves'] } });
  const from = await CurOutcome.find({ frameworkId: fromFrameworkId, retired: false });
  const to = await CurOutcome.find({ frameworkId: toFrameworkId, retired: false });
  const toIds = new Set(to.map((o) => sid(o._id)));
  const fromIds = new Set(from.map((o) => sid(o._id)));

  const hit = new Map();   // target outcome -> [{ fromCode, strength }]
  for (const l of links) {
    const f = sid(l.fromOutcomeId); const t = sid(l.toOutcomeId);
    const forward = fromIds.has(f) && toIds.has(t);
    const back = fromIds.has(t) && toIds.has(f);
    if (!forward && !back) continue;
    const target = forward ? t : f;
    const srcId = forward ? f : t;
    const src = from.find((o) => sid(o._id) === srcId);
    if (!hit.has(target)) hit.set(target, []);
    hit.get(target).push({ fromCode: src ? src.code : '', strength: l.strength, relation: l.relation });
  }

  const rows = to.map((o) => ({
    outcomeId: sid(o._id), code: o.code, statement: o.statement,
    mapped: (hit.get(sid(o._id)) || []).length,
    exact: (hit.get(sid(o._id)) || []).filter((h) => h.strength === 'exact').length,
    links: hit.get(sid(o._id)) || [],
  }));
  return {
    target: sid(toFrameworkId),
    outcomes: rows.length,
    unmapped: rows.filter((r) => !r.mapped),
    partialOnly: rows.filter((r) => r.mapped && !r.exact),
    rows,
  };
};

// Two outcomes that say the same thing in different words, so an import does not create a second
// copy of an outcome the school already has. Matched on normalised keywords, never merged
// automatically: it is a suggestion for a person.
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
  .filter((w) => w && !['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with', 'their', 'students', 'learners', 'will', 'be', 'able'].includes(w));

const similar = async (frameworkId, statement, { limit = 5 } = {}) => {
  const want = new Set(norm(statement));
  if (!want.size) return [];
  const all = await CurOutcome.find({ frameworkId, retired: false });
  const scored = all.map((o) => {
    const have = new Set([...norm(o.statement), ...(o.synonyms || []).flatMap(norm), ...(o.keywords || []).map((k) => String(k).toLowerCase())]);
    const shared = [...want].filter((w) => have.has(w)).length;
    const union = new Set([...want, ...have]).size || 1;
    return { outcomeId: sid(o._id), code: o.code, statement: o.statement, score: Math.round((shared / union) * 100) };
  });
  return scored.filter((s) => s.score >= 34).sort((a, b) => b.score - a.score).slice(0, limit);
};

module.exports = {
  verbOf, isMeasurable, bloomOf, place, reparent,
  treeOf, leavesOf, coverage, pacing, prerequisites, crosswalk, similar, norm,
};
