// A set of learning outcomes somebody else published, or that the school wrote itself.
//
// Pakistan's SNC, a province's own scheme, Cambridge, IB, and "our own English scheme of work" are
// all the same shape: a named, dated body of outcomes arranged in a tree, against which lessons and
// questions are tagged. The differences that matter are who published it and whether a school may
// edit it — a school can rewrite its own scheme at will and must not quietly edit the SNC.
//
// A framework is versioned rather than edited, because the tagging done against version 1 has to
// keep meaning what it meant. Publishing a new version leaves the old one readable and frozen, and
// `supersedes` is how a year-to-year comparison is drawn.
const mongoose = require('../lib/pgdoc');

const curFrameworkSchema = new mongoose.Schema({
  // Null schoolId means a pack that every school can read and none can edit. A school's own
  // framework carries its id and is invisible to every other school.
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', index: true, default: null },

  code: { type: String, required: true, trim: true },         // SNC-2020, CAIE-IGCSE, OWN-ENG-7
  title: { type: String, required: true, trim: true },
  titleUr: { type: String, default: '', trim: true },

  // Who published it, and therefore who may change it.
  origin: { type: String, enum: ['National', 'Provincial', 'Board', 'International', 'School'], required: true, index: true },
  publisher: { type: String, default: '', trim: true },       // Federal Ministry, PCTB, CAIE, IBO
  country: { type: String, default: 'PK', trim: true },
  province: { type: String, default: '', trim: true },

  // What it covers. Empty means it is not restricted on that axis.
  programme: { type: String, default: '', trim: true },       // Primary, IGCSE, MYP, BS Computer Science
  grades: [{ type: String, trim: true }],                     // '1', '2', 'IX', 'Year 1'
  subjects: [{ type: String, trim: true }],
  language: { type: String, default: 'en', trim: true },

  // Versioned, not edited. Draft is editable; Published and Retired are frozen.
  version: { type: String, default: '1', trim: true },
  state: { type: String, enum: ['Draft', 'Published', 'Retired'], default: 'Draft', index: true },
  publishedAt: { type: Date },
  retiredAt: { type: Date },
  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: 'CurFramework', default: null },

  // The depth names this framework uses, outermost first, so a screen can label its own levels
  // instead of saying "level 3". A national scheme has Strand / Standard / Benchmark / SLO; a
  // university has Programme outcome / Course outcome.
  levelNames: [{ type: String, trim: true }],

  notes: { type: String, default: '' },
  createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdByName: { type: String, default: '' },
}, { timestamps: true });

// One code per school per version. A shared pack (schoolId null) is unique on code and version.
curFrameworkSchema.index({ schoolId: 1, code: 1, version: 1 }, { unique: true });
curFrameworkSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('CurFramework', curFrameworkSchema);
