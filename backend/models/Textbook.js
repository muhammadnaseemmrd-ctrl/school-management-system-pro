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

// The book itself, as a file. A chapter list says what is in the book; this is the book. A school
// that has the publisher's PDF can keep it here, so a teacher planning a lesson or a paper opens
// the actual pages instead of hunting for a copy, and so the contents page can be read straight
// out of it rather than typed in by hand.
const PDF = new mongoose.Schema({
  url: { type: String, required: true, maxlength: 600 },   // only ever a URL this platform issued
  name: { type: String, default: '', maxlength: 200 },     // the file's own name, for the link text
  size: { type: Number, default: 0 },                      // bytes, so the screen can warn before a slow open
  pages: { type: Number, default: 0 },                     // 0 when the browser could not read it
  uploadedAt: Date,
  uploadedByName: { type: String, default: '', maxlength: 120 },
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
  pdf: { type: PDF, default: null },
  state: { type: String, enum: ['Draft', 'Active', 'Retired'], default: 'Draft' },
  createdById: { type: mongoose.Schema.Types.ObjectId },
  createdByName: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, subjectId: 1, standard: 1 });
schema.index({ schoolId: 1, series: 1, edition: 1, subjectId: 1, standard: 1 }, { unique: true });

module.exports = mongoose.models.Textbook || mongoose.model('Textbook', schema);
