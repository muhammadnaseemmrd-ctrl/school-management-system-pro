// An ordered route through outcomes, with the rule for what a learner does next.
//
// The branching is **deterministic**: the same evidence always produces the same next step, and
// the rule is written down on the pathway rather than decided per learner. A route that cannot be
// explained to a parent is a route a school should not be running, and "the system decided" is not
// an explanation.
//
// A teacher can override where a learner goes, and that override is an entry in `overrides` rather
// than a change to the pathway — so it is attributable, reversible, and visible to whoever looks
// next. An override that silently rewrote the route would be indistinguishable from a bug.
const mongoose = require('../lib/pgdoc');

const pathwaySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  title: { type: String, required: true, trim: true },
  titleUr: { type: String, default: '', trim: true },
  description: { type: String, default: '' },
  frameworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurFramework', default: null },
  subject: { type: String, default: '', trim: true },
  grades: [{ type: String, trim: true }],

  // What kind of route this is, which changes who it is offered to rather than how it works.
  kind: { type: String, enum: ['core', 'remediation', 'challenge', 'skills'], default: 'core', index: true },

  steps: [{
    key: { type: String, default: '', trim: true },
    outcomeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', default: null },
    title: { type: String, default: '', trim: true },
    contentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ContentItem' }],
    // Where a learner goes from here, by the evidence. Evaluated in order, first match wins, so
    // the route is reproducible from the record.
    next: [{
      when: { type: String, enum: ['mastered', 'below', 'at-or-above', 'always'], default: 'always' },
      percent: { type: Number, default: 0 },
      goTo: { type: String, default: '', trim: true },        // another step's key
      pathwayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pathway', default: null },
      // A remediation route a teacher has to agree to before a learner is sent down it.
      needsTeacher: { type: Boolean, default: false },
      note: { type: String, default: '' },
    }],
    optional: { type: Boolean, default: false },
    minutes: { type: Number, default: 0 },
  }],

  state: { type: String, enum: ['Draft', 'Published', 'Retired'], default: 'Draft', index: true },
  publishedOn: { type: String, default: '', trim: true },
  createdByName: { type: String, default: '' },
}, { timestamps: true });

pathwaySchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('Pathway', pathwaySchema);
