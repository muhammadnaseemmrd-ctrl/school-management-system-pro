// What a teacher has actually taught, chapter by chapter (PRD E13 + the AI roadmap).
//
// The teacher's own record of where the class has reached. A term paper is built from this and nothing else, so a
// chapter nobody has taught cannot appear on a paper by accident.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  classId: { type: mongoose.Schema.Types.ObjectId, required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  textbookId: { type: mongoose.Schema.Types.ObjectId, required: true },
  chapterNo: { type: Number, required: true },
  status: { type: String, enum: ['planned', 'partly', 'taught'], default: 'taught' },
  onDate: { type: Date, default: Date.now },
  note: { type: String, default: '', maxlength: 500 },
  byId: { type: mongoose.Schema.Types.ObjectId },
  byName: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, classId: 1, subjectId: 1, textbookId: 1, chapterNo: 1 }, { unique: true });
schema.index({ schoolId: 1, textbookId: 1 });

module.exports = mongoose.models.ChapterCoverage || mongoose.model('ChapterCoverage', schema);
