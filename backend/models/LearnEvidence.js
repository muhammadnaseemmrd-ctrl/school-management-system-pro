// One piece of evidence that a learner did or did not demonstrate an outcome.
//
// Append-only. A learner's record of what they have shown is not something to overwrite when a
// mark is corrected: the correction is a new row that supersedes the old one, so the history of
// what was believed when stays readable, and mastery can be recomputed from the rows rather than
// patched in place.
//
// `purpose` is the field that matters most. A diagnostic exists to find out what somebody does not
// know, and if it counts towards their grade they learn to game it and the diagnosis is worthless.
// So the distinction is stored on every row, and the mastery and grading paths read it.
const mongoose = require('../lib/pgdoc');

const PURPOSES = ['diagnostic', 'practice', 'formative', 'summative'];

const learnEvidenceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  outcomeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', required: true, index: true },

  // Why the learner was answering. A diagnostic never counts towards a grade.
  purpose: { type: String, enum: PURPOSES, required: true, index: true },

  // Where it came from. The work itself stays where it lives; this points at it.
  sourceType: { type: String, enum: ['Assessment', 'Homework', 'Marks', 'OmrScan', 'Practice', 'Observation'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  activityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Activity', default: null },

  onDate: { type: String, required: true, trim: true },       // YYYY-MM-DD, the school's own day
  scored: { type: Number, default: 0 },
  outOf: { type: Number, default: 0 },
  correct: { type: Boolean, default: false },

  // A correction supersedes rather than edits, so mastery recomputes and the history survives.
  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: 'LearnEvidence', default: null },
  supersededBy: { type: mongoose.Schema.Types.ObjectId, ref: 'LearnEvidence', default: null, index: true },
  correctionReason: { type: String, default: '' },

  recordedByName: { type: String, default: '' },
}, { timestamps: true });

learnEvidenceSchema.index({ schoolId: 1, studentId: 1, outcomeId: 1, onDate: 1 });
learnEvidenceSchema.index({ schoolId: 1, studentId: 1, purpose: 1 });

module.exports = mongoose.model('LearnEvidence', learnEvidenceSchema);
module.exports.PURPOSES = PURPOSES;
