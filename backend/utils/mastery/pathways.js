// Deciding where a learner goes next, in a way somebody can explain to a parent.
//
// The branching is deterministic: the same evidence and the same pathway always produce the same
// next step, the rules are evaluated in the order they were written, and the first match wins. The
// answer always comes back with the rule that produced it, because "the system decided" is not an
// explanation and a school that cannot explain a route should not be running it.
//
// A teacher can override it. That is not a weakness in the design — a teacher can see the child
// and this cannot — but an override is recorded alongside what the rule would have done, so the
// two can be compared later and the override can be undone.
const Pathway = require('../../models/Pathway');
const PathwayProgress = require('../../models/PathwayProgress');
const M = require('./engine');

const sid = (v) => (v == null ? '' : String(v));

const stepOf = (pathway, key) => (pathway.steps || []).find((s) => s.key === key) || null;

// Prerequisite cycles among pathways, which cannot be scheduled and so are refused rather than
// traversed. Same reasoning as M03's outcome prerequisites.
const cyclesIn = (pathway) => {
  const edges = [];
  for (const s of (pathway.steps || [])) {
    for (const n of (s.next || [])) if (n.goTo) edges.push([s.key, n.goTo]);
  }
  const next = new Map();
  for (const [a, b] of edges) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }
  const colour = new Map(); const stack = []; const found = [];
  const walk = (n) => {
    colour.set(n, 'grey'); stack.push(n);
    for (const m of (next.get(n) || [])) {
      if (colour.get(m) === 'grey') found.push([...stack.slice(stack.indexOf(m)), m]);
      else if (!colour.get(m)) walk(m);
    }
    stack.pop(); colour.set(n, 'black');
  };
  for (const k of next.keys()) if (!colour.get(k)) walk(k);
  return found;
};

// Every step's `goTo` has to name a step that exists, or a learner reaches a dead end mid-term.
const danglingIn = (pathway) => {
  const keys = new Set((pathway.steps || []).map((s) => s.key));
  const out = [];
  for (const s of (pathway.steps || [])) {
    for (const n of (s.next || [])) {
      if (n.goTo && !keys.has(n.goTo)) out.push({ from: s.key, goTo: n.goTo });
    }
  }
  return out;
};

// Where the rules say this learner goes from here, and which rule said so.
//
// Returns `needsTeacher` rather than acting on it: a remediation route a learner is put on without
// a teacher agreeing is a label applied to a child by a computer.
const decide = (pathway, step, mastery) => {
  if (!step) return { goTo: '', rule: 'none', why: 'There is no current step.' };
  const state = mastery?.state || 'no-evidence';
  const percent = mastery?.percent;

  for (const rule of (step.next || [])) {
    if (rule.when === 'always') {
      return { goTo: rule.goTo || '', pathwayId: rule.pathwayId || null, needsTeacher: !!rule.needsTeacher, rule: 'always', why: 'The step always leads here.' };
    }
    if (rule.when === 'mastered' && state === 'mastered') {
      return { goTo: rule.goTo || '', pathwayId: rule.pathwayId || null, needsTeacher: !!rule.needsTeacher, rule: 'mastered', why: `The outcome is mastered (${mastery.why}).` };
    }
    if (rule.when === 'below' && percent !== null && percent !== undefined && percent < Number(rule.percent)) {
      return { goTo: rule.goTo || '', pathwayId: rule.pathwayId || null, needsTeacher: !!rule.needsTeacher, rule: `below ${rule.percent}%`, why: `${percent}% is below ${rule.percent}%.` };
    }
    if (rule.when === 'at-or-above' && percent !== null && percent !== undefined && percent >= Number(rule.percent)) {
      return { goTo: rule.goTo || '', pathwayId: rule.pathwayId || null, needsTeacher: !!rule.needsTeacher, rule: `at or above ${rule.percent}%`, why: `${percent}% is at or above ${rule.percent}%.` };
    }
  }
  return {
    goTo: '', rule: 'no rule matched',
    why: percent === null || percent === undefined
      ? 'No evidence has been recorded for this step yet, so none of its rules apply.'
      : `None of this step's rules match ${percent}%.`,
  };
};

// The whole picture for one learner on one pathway: where they are, what the rule says next, and
// every time somebody moved them by hand.
const positionFor = async (schoolId, pathwayId, studentId, todayKey) => {
  const pathway = await Pathway.findById(pathwayId);
  if (!pathway || sid(pathway.schoolId) !== sid(schoolId)) return null;
  let progress = await PathwayProgress.findOne({ schoolId, pathwayId, studentId });
  if (!progress) {
    progress = { currentKey: (pathway.steps || [])[0]?.key || '', done: [], overrides: [], state: 'Active' };
  }
  const step = stepOf(pathway, progress.currentKey);
  const mast = await M.forStudent(schoolId, studentId, { todayKey, subject: pathway.subject });
  const forStep = step && step.outcomeId
    ? mast.outcomes.find((o) => sid(o.outcomeId) === sid(step.outcomeId)) || { state: 'no-evidence', percent: null, why: 'Nothing recorded against this step yet.' }
    : { state: 'no-evidence', percent: null, why: 'This step is not tied to an outcome, so there is nothing to measure.' };
  const nextUp = decide(pathway, step, forStep);

  return {
    pathway: { _id: pathway._id, title: pathway.title, kind: pathway.kind, steps: (pathway.steps || []).length },
    currentKey: progress.currentKey,
    currentTitle: step ? step.title : '',
    done: progress.done || [],
    mastery: forStep,
    next: nextUp,
    // Shown rather than hidden: a route that has been overridden is a route somebody should know
    // was overridden.
    overrides: (progress.overrides || []).map((o) => ({
      at: o.at, byName: o.byName, fromKey: o.fromKey, toKey: o.toKey,
      ruleWouldHave: o.ruleWouldHave, reason: o.reason, reversed: o.reversed,
    })),
    state: progress.state,
  };
};

module.exports = { stepOf, cyclesIn, danglingIn, decide, positionFor };
