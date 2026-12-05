// One thing a learner should be able to do, inside a framework.
//
// The tree is stored as a parent pointer plus a materialised `path` of ancestor ids, because the
// questions asked of it are "everything under this strand" and "every ancestor of this outcome",
// and pgdoc has no recursive query. The path is maintained on save; it is derived, so it is never
// the authority — `parentId` is.
//
// `verb` is kept apart from the statement on purpose. An outcome written as "understand fractions"
// cannot be assessed and cannot be reported on, and the only reliable moment to catch that is when
// somebody writes it. The verb list is Bloom's, and an outcome whose verb is not measurable is
// still saved — refusing it would just make people put the real verb in the statement — but it is
// reported by the audit so a head of department can see them all in one list.
const mongoose = require('../lib/pgdoc');

// Measurable verbs, by Bloom level. Not exhaustive and not meant to be: it is a check against the
// handful of verbs that make an outcome impossible to assess, not a style guide.
const MEASURABLE = {
  remember: ['define', 'list', 'name', 'recall', 'recognise', 'state', 'label', 'identify', 'match'],
  understand: ['describe', 'explain', 'summarise', 'classify', 'compare', 'interpret', 'illustrate', 'paraphrase'],
  apply: ['apply', 'calculate', 'solve', 'demonstrate', 'use', 'compute', 'construct', 'measure', 'draw'],
  analyse: ['analyse', 'differentiate', 'distinguish', 'examine', 'organise', 'deconstruct', 'test'],
  evaluate: ['evaluate', 'justify', 'critique', 'defend', 'judge', 'argue', 'recommend', 'assess'],
  create: ['create', 'design', 'compose', 'plan', 'produce', 'write', 'develop', 'formulate'],
};

// The ones that cannot be observed, so cannot be assessed.
const UNMEASURABLE = ['understand', 'know', 'appreciate', 'be aware', 'be familiar', 'learn', 'grasp', 'realise', 'comprehend'];

const curOutcomeSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', index: true, default: null },
  frameworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurFramework', required: true, index: true },

  code: { type: String, required: true, trim: true },         // 1.2.3, SLO-M-4-07
  statement: { type: String, required: true, trim: true },
  statementUr: { type: String, default: '', trim: true },

  // The tree.
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome', default: null, index: true },
  path: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome' }],   // ancestors, outermost first
  depth: { type: Number, default: 0, index: true },
  position: { type: Number, default: 0 },

  // What kind of outcome this is. A programme outcome and a course outcome are mapped to each
  // other rather than nested, because one course outcome usually serves several programme ones.
  kind: { type: String, enum: ['Strand', 'Standard', 'Benchmark', 'Outcome', 'Programme'], default: 'Outcome', index: true },

  verb: { type: String, default: '', trim: true },
  bloom: { type: String, enum: ['', 'remember', 'understand', 'apply', 'analyse', 'evaluate', 'create'], default: '' },
  measurable: { type: Boolean, default: true },               // set on save from the verb

  grade: { type: String, default: '', trim: true },
  subject: { type: String, default: '', trim: true },

  // Other words for the same outcome, so a search or an import matches it. This is what makes a
  // crosswalk between two frameworks findable rather than typed out by hand.
  synonyms: [{ type: String, trim: true }],
  keywords: [{ type: String, trim: true }],

  retired: { type: Boolean, default: false, index: true },
}, { timestamps: true });

curOutcomeSchema.index({ schoolId: 1, frameworkId: 1, code: 1 }, { unique: true });
curOutcomeSchema.index({ frameworkId: 1, parentId: 1 });
curOutcomeSchema.index({ frameworkId: 1, grade: 1, subject: 1 });

module.exports = mongoose.model('CurOutcome', curOutcomeSchema);
module.exports.MEASURABLE = MEASURABLE;
module.exports.UNMEASURABLE = UNMEASURABLE;
