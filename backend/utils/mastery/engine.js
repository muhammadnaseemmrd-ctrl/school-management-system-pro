// Whether a learner has demonstrated an outcome, how confident that judgement is, and when they
// should see it again.
//
// Three rules shape everything here.
//
// **A diagnostic never counts.** A diagnostic exists to find out what somebody does not know. If
// it feeds a grade or a mastery figure, learners learn to under-perform on it and the diagnosis is
// worthless. So diagnostic evidence is read for gap-finding and excluded from mastery, and that is
// not configurable.
//
// **Mastery needs more than one good afternoon.** A single correct answer is not evidence of
// learning, so a threshold alone is not enough: the school's `minAttempts` and `minDays` have to be
// met before the word is used, and `confidence` says how much evidence there actually is.
//
// **Everything is recomputed, never patched.** Evidence is append-only, so a corrected mark means
// recomputing from the rows rather than adjusting a stored figure. That is what makes a correction
// safe to make.
const LearnEvidence = require('../../models/LearnEvidence');
const MasterySetting = require('../../models/MasterySetting');
const ReviewCard = require('../../models/ReviewCard');

const sid = (v) => (v == null ? '' : String(v));
const round = (n, p = 0) => { const m = 10 ** p; return Math.round(n * m) / m; };
const dayAdd = (key, n) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);

const DEFAULTS = { thresholdPercent: 80, minAttempts: 3, minDays: 2, staleAfterDays: 180 };

// The school's rule, narrowed by subject or grade where it has set one. The most specific wins.
const settingFor = async (schoolId, { subject = '', grade = '' } = {}) => {
  const all = await MasterySetting.find({ schoolId });
  const pick = all.find((s) => s.scope === 'subject' && s.subject === subject && subject)
    || all.find((s) => s.scope === 'grade' && s.grade === grade && grade)
    || all.find((s) => s.scope === 'school');
  return {
    thresholdPercent: pick?.thresholdPercent ?? DEFAULTS.thresholdPercent,
    minAttempts: pick?.minAttempts ?? DEFAULTS.minAttempts,
    minDays: pick?.minDays ?? DEFAULTS.minDays,
    staleAfterDays: pick?.staleAfterDays ?? DEFAULTS.staleAfterDays,
    // Not read from the record: a diagnostic never counts, whatever is stored.
    diagnosticsCount: false,
    source: pick ? pick.scope : 'default',
  };
};

// Evidence that actually counts: current rows only, and never a diagnostic.
const countable = (rows) => rows.filter((r) => !r.supersededBy && r.purpose !== 'diagnostic');

// What one outcome looks like for one learner.
//
// `confidence` is deliberately not a probability. It is a plain statement of how much evidence
// there is, in three words a teacher can act on, because a number between 0 and 1 invites being
// read as something it is not.
const forOutcome = (rows, setting, todayKey) => {
  const useful = countable(rows);
  if (!useful.length) {
    return {
      state: 'no-evidence', percent: null, attempts: 0, days: 0,
      confidence: 'none', stale: false, lastOn: '',
      why: 'Nothing has been recorded against this outcome yet.',
    };
  }
  const scored = useful.filter((r) => (r.outOf || 0) > 0);
  const totalScored = scored.reduce((n, r) => n + (r.scored || 0), 0);
  const totalOutOf = scored.reduce((n, r) => n + (r.outOf || 0), 0);
  // Where nothing was out of anything, fall back to the plain right/wrong count.
  const percent = totalOutOf > 0
    ? round((totalScored / totalOutOf) * 100, 1)
    : round((useful.filter((r) => r.correct).length / useful.length) * 100, 1);

  const dates = [...new Set(useful.map((r) => r.onDate))].sort();
  const lastOn = dates[dates.length - 1];
  const days = dates.length;
  const attempts = useful.length;
  const stale = !!(setting.staleAfterDays && todayKey && daysBetween(lastOn, todayKey) > setting.staleAfterDays);

  const enough = attempts >= setting.minAttempts && days >= setting.minDays;
  const over = percent >= setting.thresholdPercent;

  let state;
  let why;
  if (!enough && over) {
    state = 'promising';
    why = `${percent}% is above the ${setting.thresholdPercent}% this school asks for, but on ${attempts} attempt${attempts === 1 ? '' : 's'} over ${days} day${days === 1 ? '' : 's'} — the school wants ${setting.minAttempts} over ${setting.minDays}. One good afternoon is not yet learning.`;
  } else if (enough && over && stale) {
    state = 'stale';
    why = `Demonstrated at ${percent}%, but not since ${lastOn}. The school treats anything older than ${setting.staleAfterDays} days as needing to be shown again.`;
  } else if (enough && over) {
    state = 'mastered';
    why = `${percent}% over ${attempts} attempts on ${days} separate days, against a threshold of ${setting.thresholdPercent}%.`;
  } else if (percent >= setting.thresholdPercent * 0.6) {
    state = 'working';
    why = `${percent}%, against a threshold of ${setting.thresholdPercent}%.`;
  } else {
    state = 'struggling';
    why = `${percent}% over ${attempts} attempt${attempts === 1 ? '' : 's'}, well below the ${setting.thresholdPercent}% threshold.`;
  }

  // How much evidence there is, said in words rather than as a figure that invites over-reading.
  const confidence = attempts >= setting.minAttempts * 2 && days >= setting.minDays * 2 ? 'good'
    : (enough ? 'fair' : 'thin');

  return { state, percent, attempts, days, confidence, stale, lastOn, why };
};

// Every outcome a learner has evidence against. Recomputed from the rows each time, which is what
// makes a corrected mark safe: there is no stored figure to go stale.
const forStudent = async (schoolId, studentId, { todayKey, subject = '', grade = '' } = {}) => {
  const setting = await settingFor(schoolId, { subject, grade });
  const rows = await LearnEvidence.find({ schoolId, studentId });
  const byOutcome = new Map();
  for (const r of rows) {
    const k = sid(r.outcomeId);
    if (!byOutcome.has(k)) byOutcome.set(k, []);
    byOutcome.get(k).push(r);
  }
  const out = [];
  for (const [outcomeId, group] of byOutcome) {
    out.push({ outcomeId, ...forOutcome(group, setting, todayKey) });
  }
  return {
    setting,
    outcomes: out.sort((a, b) => (a.percent ?? 999) - (b.percent ?? 999)),
    mastered: out.filter((o) => o.state === 'mastered').length,
    struggling: out.filter((o) => o.state === 'struggling'),
    stale: out.filter((o) => o.stale),
    thin: out.filter((o) => o.confidence === 'thin' && o.state !== 'no-evidence'),
    // Said once, so nothing downstream has to infer it.
    note: 'Diagnostic results are excluded from these figures by design: a diagnostic that counts towards a grade stops telling anybody the truth.',
  };
};

// What a diagnostic found, which is the opposite question: where the gaps are. Read only from
// diagnostic evidence, so the answer is not contaminated by work done for marks.
const gapsFromDiagnostic = async (schoolId, studentId, { since = '' } = {}) => {
  const rows = (await LearnEvidence.find({ schoolId, studentId, purpose: 'diagnostic' }))
    .filter((r) => !r.supersededBy && (!since || r.onDate >= since));
  const byOutcome = new Map();
  for (const r of rows) {
    const k = sid(r.outcomeId);
    const cur = byOutcome.get(k) || { outcomeId: k, attempts: 0, scored: 0, outOf: 0, lastOn: '' };
    cur.attempts += 1;
    cur.scored += r.scored || 0;
    cur.outOf += r.outOf || 0;
    if (r.onDate > cur.lastOn) cur.lastOn = r.onDate;
    byOutcome.set(k, cur);
  }
  const rowsOut = [...byOutcome.values()].map((r) => ({
    ...r,
    percent: r.outOf ? round((r.scored / r.outOf) * 100, 1) : null,
  })).sort((a, b) => (a.percent ?? 999) - (b.percent ?? 999));
  return {
    outcomes: rowsOut,
    gaps: rowsOut.filter((r) => r.percent !== null && r.percent < 50),
    note: 'From diagnostic work only, and it counts towards nothing. This is what the learner did not know when asked.',
  };
};

// ── spaced retrieval ────────────────────────────────────────────────────────

// The next interval, by a rule that can be said out loud.
//
// Right: the interval multiplies by the ease, which drifts up slightly. Wrong: back to one day and
// the ease drops. The ease is held between 1.3 and 2.8 so a card never gets scheduled so far out
// that it may as well be never — eight months is past the end of the school year.
const schedule = (card, wasRight, todayKey) => {
  const ease = Math.min(2.8, Math.max(1.3, Number(card.ease) || 2));
  if (!wasRight) {
    return {
      intervalDays: 1,
      ease: Math.max(1.3, round(ease - 0.2, 2)),
      streak: 0,
      lapses: (card.lapses || 0) + 1,
      dueOn: dayAdd(todayKey, 1),
      reason: 'Answered wrong, so it comes back tomorrow and the gaps grow more slowly from here.',
    };
  }
  const streak = (card.streak || 0) + 1;
  const interval = streak === 1 ? 1 : (streak === 2 ? 3 : Math.min(120, Math.round((card.intervalDays || 1) * ease)));
  const nextEase = Math.min(2.8, round(ease + 0.05, 2));
  return {
    intervalDays: interval,
    ease: nextEase,
    streak,
    lapses: card.lapses || 0,
    dueOn: dayAdd(todayKey, interval),
    reason: streak <= 2
      ? `Answered right ${streak === 1 ? 'once' : 'twice'}, so it comes back in ${interval} day${interval === 1 ? '' : 's'}.`
      : `Answered right ${streak} times running, so the gap grew from ${card.intervalDays || 1} to ${interval} days.`,
  };
};

// What is due today, oldest-overdue first, capped so a learner returning after a holiday is not
// handed four hundred cards and nothing at all gets done.
const dueFor = async (schoolId, studentId, todayKey, { limit = 20 } = {}) => {
  const all = await ReviewCard.find({ schoolId, studentId, state: 'Active' });
  const due = all.filter((c) => c.dueOn <= todayKey)
    .sort((a, b) => String(a.dueOn).localeCompare(String(b.dueOn)));
  return {
    todayKey,
    waiting: due.length,
    cards: due.slice(0, limit),
    // The honest version of a backlog, rather than silently showing twenty of four hundred.
    note: due.length > limit
      ? `${due.length} are waiting. Showing the ${limit} longest overdue — the rest keep their place.`
      : '',
  };
};

module.exports = {
  DEFAULTS, settingFor, countable, forOutcome, forStudent, gapsFromDiagnostic,
  schedule, dueFor, dayAdd, daysBetween,
};
