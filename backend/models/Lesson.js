// A plan for one lesson, or a template for writing them.
//
// Three things already exist that this must not duplicate: Homework is what a class was asked to
// do, ChapterCoverage is what a class has been taught, and Activity (M02) is the reference that
// puts either on a learning space's list. A Lesson is the plan a teacher writes beforehand — what
// the lesson is for, what it uses, how it runs — and it is the only one of the four that a head of
// department reviews before it happens.
//
// `isTemplate` is the same record with no date and no class. A school writes "our science practical
// template" once, every teacher starts from it, and the sections the school wants filled in are
// the template's sections. That keeps one shape in one place instead of a Word file passed around.
const mongoose = require('../lib/pgdoc');

const lessonSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  campusId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campus' },

  title: { type: String, required: true, trim: true },
  titleUr: { type: String, default: '', trim: true },

  // A template has no class, no date and no teacher of its own.
  isTemplate: { type: Boolean, default: false, index: true },
  templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', default: null },

  spaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningSpace', default: null, index: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', default: null, index: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null, index: true },

  onDate: { type: String, default: '', trim: true },        // YYYY-MM-DD, the school's own day
  period: { type: Number, default: 0 },
  minutes: { type: Number, default: 0 },

  // What the lesson is for, and where that came from. Tagging to outcomes is what makes coverage
  // and gap reporting possible at all; without it a scheme of work is a list of titles.
  outcomeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome' }],
  textbookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Textbook', default: null },
  chapterNo: { type: Number, default: 0 },

  // The plan itself. Free-form sections rather than fixed fields, because a nursery rhyme lesson
  // and a university lab have nothing in common except that somebody planned them.
  sections: [{
    heading: { type: String, default: '', trim: true },
    body: { type: String, default: '' },
    minutes: { type: Number, default: 0 },
    required: { type: Boolean, default: false },            // on a template: must be filled in
  }],

  contentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ContentItem' }],

  // Reviewed before it happens, by somebody other than the author. The same separation the rest of
  // the product uses: whoever writes it does not approve it.
  state: { type: String, enum: ['Draft', 'Submitted', 'Approved', 'Returned', 'Archived'], default: 'Draft', index: true },
  submittedAt: { type: Date },
  reviewedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedByName: { type: String, default: '' },
  reviewedAt: { type: Date },
  reviewNote: { type: String, default: '' },

  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  authorName: { type: String, default: '' },
}, { timestamps: true });

lessonSchema.index({ schoolId: 1, classId: 1, onDate: 1 });
lessonSchema.index({ schoolId: 1, state: 1 });
lessonSchema.index({ schoolId: 1, isTemplate: 1 });

module.exports = mongoose.model('Lesson', lessonSchema);
