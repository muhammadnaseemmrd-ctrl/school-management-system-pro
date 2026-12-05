// When a learner should next see something again.
//
// Spaced retrieval, scheduled by a plain deterministic rule rather than anything that could be
// called a model. The reason it is deterministic is that a learner and a teacher both have to be
// able to ask "why is this due today" and get an answer: the interval doubled because the last
// answer was right, or it reset because it was wrong. A schedule nobody can explain is a schedule
// teachers switch off.
//
// `ease` is kept inside a narrow band deliberately. Letting intervals grow without limit means a
// card scheduled eight months out, which for a school term is the same as never.
const mongoose = require('../lib/pgdoc');

const reviewCardSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  outcomeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', required: true, index: true },

  // What the learner is actually shown. A card points at content or a question rather than
  // holding a copy, for the same reason M02's activities do.
  contentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContentItem', default: null },
  questionId: { type: mongoose.Schema.Types.ObjectId, default: null },
  prompt: { type: String, default: '', trim: true },

  dueOn: { type: String, required: true, trim: true, index: true },
  intervalDays: { type: Number, default: 1 },
  ease: { type: Number, default: 2 },              // held between 1.3 and 2.8
  streak: { type: Number, default: 0 },
  lapses: { type: Number, default: 0 },
  seen: { type: Number, default: 0 },
  lastSeenOn: { type: String, default: '', trim: true },

  // Why it is due when it is, in words, so a learner can be told.
  lastReason: { type: String, default: '' },

  state: { type: String, enum: ['Active', 'Suspended', 'Retired'], default: 'Active', index: true },
  suspendedReason: { type: String, default: '' },
}, { timestamps: true });

reviewCardSchema.index({ schoolId: 1, studentId: 1, dueOn: 1, state: 1 });
reviewCardSchema.index({ schoolId: 1, studentId: 1, outcomeId: 1 }, { unique: true });

module.exports = mongoose.model('ReviewCard', reviewCardSchema);
