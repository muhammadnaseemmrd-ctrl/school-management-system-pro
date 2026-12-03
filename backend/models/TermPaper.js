// A printed paper drafted from the chapters a class has actually been taught (the AI roadmap's first promise).
//
// The draft is a proposal, never a verdict: every question is shown to the teacher, who may swap or remove any of
// them, and the paper is nothing until that teacher approves it. Where the bank could not fill a section, the paper
// says so in plain words rather than quietly producing a shorter paper.
const mongoose = require('../lib/pgdoc');

const PICK = new mongoose.Schema({
  ref: { type: mongoose.Schema.Types.ObjectId, required: true },
  itemKey: { type: String, default: '' },
  version: { type: Number, default: 1 },
  kind: { type: String, default: '' },
  marks: { type: Number, default: 1 },
  chapterNo: { type: Number, default: null },
  stem: { type: String, default: '' },              // a copy as it stood when the paper was drafted
  section: { type: String, default: '' },           // which part of the paper it sits in
}, { _id: false });

const SHORT = new mongoose.Schema({
  section: { type: String, default: '' },
  chapterNo: { type: Number, default: null },
  kind: { type: String, default: '' },
  wanted: { type: Number, default: 0 },
  found: { type: Number, default: 0 },
}, { _id: false });

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  title: { type: String, required: true, maxlength: 160 },
  classId: { type: mongoose.Schema.Types.ObjectId, required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  textbookId: { type: mongoose.Schema.Types.ObjectId, required: true },
  chapters: { type: [Number], default: [] },         // only these may appear
  term: { type: String, default: '', maxlength: 60 },
  totalMarks: { type: Number, default: 0 },
  askedMarks: { type: Number, default: 0 },          // what the teacher asked for, kept even when the bank fell short
  durationMin: { type: Number, default: 90 },
  mix: { type: mongoose.Schema.Types.Mixed, default: {} },  // { mcq, short, long } shares the teacher chose
  items: { type: [PICK], default: [] },
  shortfall: { type: [SHORT], default: [] },
  seed: { type: String, default: '' },               // so the same paper redraws identically
  state: { type: String, enum: ['Draft', 'Approved', 'Withdrawn'], default: 'Draft' },
  byId: { type: mongoose.Schema.Types.ObjectId }, byName: { type: String, default: '' },
  approvedById: { type: mongoose.Schema.Types.ObjectId }, approvedByName: { type: String, default: '' }, approvedAt: Date,
  withdrawnReason: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, classId: 1, subjectId: 1 });
schema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.models.TermPaper || mongoose.model('TermPaper', schema);
