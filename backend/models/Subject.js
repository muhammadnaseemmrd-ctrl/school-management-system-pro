const mongoose = require('../lib/pgdoc');

const subjectSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Subject name is required'],
    },
    code: {
      type: String,
      required: true,
    },
    description: String,
    // lessons of this subject need this kind of room (e.g. Lab); left empty for any room
    roomKind: { type: String, enum: ['Classroom', 'Lab', 'Library', 'Hall', 'Sports', 'Computer', 'Other'] },
    maxMarks: {
      type: Number,
      default: 100,
    },
    minMarks: {
      type: Number,
      default: 35,
    },
    standard: {
      type: String,
    },
    // Lectures needed per standard (can differ per class)
    lecturesPerStandard: [
      {
        standard: { type: String, required: true },
        weeklyLectures: { type: Number, default: 5 },
        // Minutes, as a string. Not an enum: schools run 35 and 40 minute periods, and the
        // three-value list silently rejected anything else. Any whole number of minutes from
        // 5 to 240 is accepted; the timetable generator reads the school's own timing settings
        // for the actual period length, so this is the subject's own note of what it needs.
        lectureDuration: {
          type: String, default: '60',
          validate: { validator: (v) => v === undefined || v === null || v === '' || (/^\d{1,3}$/.test(String(v)) && Number(v) >= 5 && Number(v) <= 240), message: 'A lecture length must be a whole number of minutes between 5 and 240.' },
        },
        // Optional: left blank, the timetable generator falls back to 40 lectures a year.
        totalPortionLectures: { type: Number, default: null },
        weightage: { type: Number, default: 1 }
      }
    ],
    // Overall default weekly lectures if no per-standard entry
    defaultWeeklyLectures: {
      type: Number,
      default: 5,
    },
    // Subject weight for timetable priority (higher = more spread out)
    weightage: {
      type: Number,
      default: 1,
    },
    assignedTeachers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
      },
    ],
  },
  { timestamps: true }
);

subjectSchema.index({ schoolId: 1, code: 1 }, { unique: true });

// Query paths (indexing is part of the schema, so every environment gets it)
subjectSchema.index({ schoolId: 1, standard: 1 });

module.exports = mongoose.model('Subject', subjectSchema);
