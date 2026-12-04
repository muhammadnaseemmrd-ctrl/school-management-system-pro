// A place where teaching happens, whatever kind of institution it is.
//
// The product already has three things that are "a group of learners being taught": a school Class,
// a university RegSection and a training TrCohort. None of them knows about the others, so every
// feature built on top had to be built three times or, more often, once for schools only.
//
// A LearningSpace is not a fourth. It holds the id of the record that already exists and takes its
// name, its roster and its term from there. Nothing about a learner is stored here. Delete every
// LearningSpace and the school has lost nothing; delete a Class and its space is an empty shell
// pointing at a record that is gone, which is exactly the asymmetry that proves ownership stayed
// where it was.
const mongoose = require('../lib/pgdoc');

const learningSpaceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  campusId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campus' },

  // Where the real record lives. Both together are unique: one space per source record.
  sourceType: { type: String, required: true, enum: ['Class', 'RegSection', 'TrCohort'], index: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },

  // Kept only so a list of spaces can be drawn without reading three other tables. Refreshed from
  // the source; never edited here, and never the authority for anything.
  displayName: { type: String, default: '' },
  subjectName: { type: String, default: '' },
  academicYear: { type: String, default: '' },

  // What belongs to the space itself rather than to the record underneath it.
  state: { type: String, enum: ['Active', 'Archived'], default: 'Active', index: true },
  openedAt: { type: Date, default: Date.now },
  archivedAt: { type: Date },

  // Set by the backfill sweep, so a space created by it can be told from one made by hand.
  derivedBy: { type: String, default: '' },
  refreshedAt: { type: Date },
}, { timestamps: true });

learningSpaceSchema.index({ schoolId: 1, sourceType: 1, sourceId: 1 }, { unique: true });
learningSpaceSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('LearningSpace', learningSpaceSchema);
