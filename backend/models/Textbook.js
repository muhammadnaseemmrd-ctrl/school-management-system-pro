// A book a class actually studies from: a series, an edition of it, and its numbered chapters (PRD E13 + the AI roadmap).
//
// This exists so that "I have taught chapters 1 to 3" means something the machine can check. Before this, a question
// carried a free-text topic, so nothing could tell whether a question belonged to a chapter the class had reached.
const mongoose = require('../lib/pgdoc');

const CHAPTER = new mongoose.Schema({
  no: { type: Number, required: true },               // 1, 2, 3 … as printed in the book
  title: { type: String, required: true, maxlength: 160 },
  titleUr: { type: String, default: '', maxlength: 160 },
  topics: { type: [String], default: [] },            // the headings inside the chapter, used to match questions
  weight: { type: Number, default: 0 },               // optional share of the paper, 0 means "work it out evenly"
  notes: { type: String, default: '', maxlength: 500 },
}, { _id: false });

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  series: { type: String, required: true, maxlength: 120 },     // "Star Edition"
  edition: { type: String, default: '', maxlength: 40 },        // "12th"
  publisher: { type: String, default: '', maxlength: 120 },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  standard: { type: String, required: true, maxlength: 20 },    // the class level the book is for, e.g. "12"
  language: { type: String, enum: ['en', 'ur', 'both'], default: 'en' },
  chapters: { type: [CHAPTER], default: [] },
  state: { type: String, enum: ['Draft', 'Active', 'Retired'], default: 'Draft' },
  createdById: { type: mongoose.Schema.Types.ObjectId },
  createdByName: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, subjectId: 1, standard: 1 });
schema.index({ schoolId: 1, series: 1, edition: 1, subjectId: 1, standard: 1 }, { unique: true });

module.exports = mongoose.models.Textbook || mongoose.model('Textbook', schema);
