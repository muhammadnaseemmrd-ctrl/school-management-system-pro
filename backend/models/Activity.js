// A piece of work, pointed at rather than copied.
//
// Homework, a quiz, a term paper and a scanned exam are four different records with four different
// screens, and a teacher thinks of them as one list: the work this class has. An Activity is that
// list entry. It holds the id of the record that owns the work and nothing of the work itself —
// no question, no mark, no due date.
//
// The rule from the migration plan is mechanical and worth stating as a test: delete an Activity
// and nothing academic is lost; delete its source and the Activity is orphaned. If a field ever
// appears both here and on the source, the source wins and this one is a bug.
const mongoose = require('../lib/pgdoc');

const activitySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  spaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningSpace', required: true, index: true },

  // The record that owns the work. One Activity per source record.
  sourceType: {
    type: String, required: true, index: true,
    enum: ['Homework', 'Assessment', 'TermPaper', 'OmrBatch', 'Exam'],
  },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },

  // What kind of thing it is to a person, which is coarser than the model name and is what the
  // canonical route filters on (?type=homework).
  kind: { type: String, required: true, enum: ['homework', 'assessment', 'paper', 'exam'], index: true },

  // Kept so a list can be drawn in one query. Refreshed from the source; never the authority.
  title: { type: String, default: '' },
  dueAt: { type: Date },

  // What belongs to the list rather than to the work: where it sits and whether learners see it.
  position: { type: Number, default: 0 },
  visibleToLearners: { type: Boolean, default: true },
  state: { type: String, enum: ['Listed', 'Hidden', 'Removed'], default: 'Listed', index: true },

  addedBy: { type: mongoose.Schema.Types.ObjectId },
  addedByName: { type: String, default: '' },
  derivedBy: { type: String, default: '' },
  refreshedAt: { type: Date },
}, { timestamps: true });

activitySchema.index({ schoolId: 1, sourceType: 1, sourceId: 1 }, { unique: true });
activitySchema.index({ spaceId: 1, state: 1, position: 1 });

module.exports = mongoose.model('Activity', activitySchema);
