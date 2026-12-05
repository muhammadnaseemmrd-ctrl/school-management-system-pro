// "This outcome and that one are the same thing, or nearly."
//
// Two separate jobs wear the same shape, which is why they share a table. A university maps each
// course outcome to the programme outcomes it serves, and reports coverage per programme outcome.
// A school moving from one framework to another, or teaching two at once, maps its own scheme to
// the national one so that one piece of evidence counts for both.
//
// `strength` is the honest part. A crosswalk is almost never exact, and an accreditation panel
// asking "where is this programme outcome taught?" deserves to see which links were judged partial.
// Nothing here is inferred: a link exists because a person made it, and `byName` records who.
const mongoose = require('../lib/pgdoc');

const curLinkSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  fromOutcomeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', required: true, index: true },
  toOutcomeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', required: true, index: true },

  // Kept so a list can be drawn and filtered without reading both outcomes.
  fromFrameworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurFramework', index: true },
  toFrameworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurFramework', index: true },

  // What the link means. 'serves' is a course outcome contributing to a programme outcome;
  // 'equivalent' is a crosswalk between frameworks; 'requires' is a prerequisite.
  relation: { type: String, enum: ['serves', 'equivalent', 'requires'], default: 'equivalent', index: true },
  strength: { type: String, enum: ['exact', 'partial', 'related'], default: 'partial' },
  note: { type: String, default: '' },

  byId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  byName: { type: String, default: '' },
}, { timestamps: true });

// One link per pair per relation: mapping the same two outcomes twice is a mistake, not a nuance.
curLinkSchema.index({ schoolId: 1, fromOutcomeId: 1, toOutcomeId: 1, relation: 1 }, { unique: true });

module.exports = mongoose.model('CurLink', curLinkSchema);
