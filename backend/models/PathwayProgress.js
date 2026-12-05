// Where one learner has got to on one pathway, and every time somebody moved them by hand.
//
// `overrides` is append-only. A teacher who sends a learner forward past a step they have not
// mastered may well be right — they can see the child and the system cannot — but the record has
// to say who did it, when, why, and what the rule would have done instead. Reversing it is
// another entry, not a deletion.
const mongoose = require('../lib/pgdoc');

const pathwayProgressSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  pathwayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pathway', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },

  currentKey: { type: String, default: '', trim: true },
  done: [{ type: String, trim: true }],                        // step keys completed
  startedOn: { type: String, default: '', trim: true },
  lastMovedOn: { type: String, default: '', trim: true },

  // Every hand move, kept.
  overrides: [{
    at: { type: Date, default: Date.now },
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '' },
    fromKey: { type: String, default: '' },
    toKey: { type: String, default: '' },
    // What the rule said, so the two can be compared later.
    ruleWouldHave: { type: String, default: '' },
    reason: { type: String, default: '' },
    reversed: { type: Boolean, default: false },
    reversedAt: { type: Date },
    reversedByName: { type: String, default: '' },
  }],

  // A remediation route a teacher agreed to, with who agreed.
  remediationApprovedBy: { type: String, default: '' },
  remediationApprovedAt: { type: Date },

  state: { type: String, enum: ['Active', 'Completed', 'Paused'], default: 'Active', index: true },
}, { timestamps: true });

pathwayProgressSchema.index({ schoolId: 1, pathwayId: 1, studentId: 1 }, { unique: true });

module.exports = mongoose.model('PathwayProgress', pathwayProgressSchema);
