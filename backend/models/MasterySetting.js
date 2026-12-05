// What this institution counts as having learned something.
//
// A threshold is a policy choice, not a constant, and schools genuinely disagree: 80% once is
// mastery in one place, three correct attempts on separate days in another. Hard-coding 70% would
// have every school arguing with a number they cannot change.
//
// `minAttempts` and `minDays` are the part that stops a single lucky answer counting as mastery,
// and they are why `confidence` exists further down: a learner who got one question right has not
// demonstrated the same thing as one who got six right over three weeks, and reporting both as
// "mastered" is the failure this whole area exists to avoid.
const mongoose = require('../lib/pgdoc');

const masterySettingSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  // One default per school, and optional overrides per subject or per stage.
  scope: { type: String, enum: ['school', 'subject', 'grade'], default: 'school' },
  subject: { type: String, default: '', trim: true },
  grade: { type: String, default: '', trim: true },

  // The share of a learner's attempts that has to be right.
  thresholdPercent: { type: Number, default: 80 },
  // How much evidence before the word "mastered" is used at all.
  minAttempts: { type: Number, default: 3 },
  // Spread over at least this many separate days, so one good afternoon is not mastery.
  minDays: { type: Number, default: 2 },
  // Mastery decays: something demonstrated a year ago and never since is not current knowledge.
  staleAfterDays: { type: Number, default: 180 },

  // Whether a diagnostic result may ever count. The answer is no and it is not configurable; the
  // field exists so that the refusal is visible in the settings a school reads rather than being
  // a surprise buried in code.
  diagnosticsCount: { type: Boolean, default: false },

  setByName: { type: String, default: '' },
}, { timestamps: true });

masterySettingSchema.index({ schoolId: 1, scope: 1, subject: 1, grade: 1 }, { unique: true });

module.exports = mongoose.model('MasterySetting', masterySettingSchema);
