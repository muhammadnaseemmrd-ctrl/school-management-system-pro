const mongoose = require('../lib/pgdoc');

const examSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: false,
    },
    date: {
      type: Date,
      required: true,
    },
    startTime: String,
    endTime: String,
    totalMarks: {
      type: Number,
      default: 100,
    },
    passingMarks: {
      type: Number,
      default: 35,
    },
    duration: String,
  },
  { timestamps: true }
);

// Query paths (indexing is part of the schema, so every environment gets it)
examSchema.index({ schoolId: 1, classId: 1, date: 1 });
examSchema.index({ schoolId: 1, date: -1 });

// A date sheet is these rows, grouped and published (E07).
//
// Every piece of a date sheet was already here — the class, the subject, the day, the start and
// end time — but nothing tied one subject's paper to the next, and no student could see any of
// it. They only ever saw their marks, after the fact. `term` is the sheet a paper belongs to
// ("First Term 2026"); `published` is whether the school has shown it to anyone yet, because a
// date sheet being drafted changes several times before it is right and a family must not be
// reading a draft.
examSchema.add({
  term: { type: String, default: '', trim: true, maxlength: 60 },
  room: { type: String, default: '', trim: true, maxlength: 40 },
  syllabus: { type: String, default: '', trim: true, maxlength: 400 },   // what the paper covers
  published: { type: Boolean, default: false },
  publishedAt: { type: Date, default: null },
  publishedByName: { type: String, default: '' },
});

// The date sheet for one class and term, in date order; and what a family is allowed to see.
examSchema.index({ schoolId: 1, term: 1, classId: 1, date: 1 });
examSchema.index({ schoolId: 1, classId: 1, published: 1, date: 1 });

module.exports = mongoose.model('Exam', examSchema);
