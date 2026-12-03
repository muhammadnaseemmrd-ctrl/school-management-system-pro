// What a school does differently for one child, and why (PRD E21 neighbour; inclusive education).
//
// The split down the middle of this model is the point of it. `needs` is about the child and is private: a
// diagnosis belongs to the family. `adjustments` is about the school and travels to whoever teaches them, without
// the reason attached. A class teacher is told to give extra time and a seat at the front; they are not told why.
const mongoose = require('../lib/pgdoc');

const GOAL = new mongoose.Schema({
  text: { type: String, required: true, maxlength: 300 },
  by: { type: Date, default: null },
  state: { type: String, enum: ['working', 'met', 'dropped'], default: 'working' },
  note: { type: String, default: '', maxlength: 300 },
  updatedAt: { type: Date, default: Date.now },
}, { _id: true });

const ADJ = new mongoose.Schema({
  id: { type: String, required: true },          // from the catalogue
  detail: { type: String, default: '', maxlength: 200 },   // "25% extra", "front left, near the window"
  inExams: { type: Boolean, default: false },
  addedByName: { type: String, default: '' },
}, { _id: false });

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  studentName: { type: String, default: '' },

  // private: only the people named on the plan, and only with the family's consent recorded
  needs: { type: [String], default: [] },
  summary: { type: String, default: '', maxlength: 1000 },     // what the family and the school agreed, in words
  diagnosisNote: { type: String, default: '', maxlength: 1000 },
  consentId: { type: mongoose.Schema.Types.ObjectId, default: null },
  consentGiven: { type: Boolean, default: false },
  consentNote: { type: String, default: '', maxlength: 300 },

  // shared with whoever teaches the child
  adjustments: { type: [ADJ], default: [] },
  classroomNote: { type: String, default: '', maxlength: 600 },  // written for a teacher to read in ten seconds

  goals: { type: [GOAL], default: [] },
  team: { type: [{ id: mongoose.Schema.Types.ObjectId, role: String, name: String, part: String }], default: [] },

  state: { type: String, enum: ['Draft', 'Active', 'Review', 'Closed'], default: 'Draft' },
  startedOn: { type: Date, default: Date.now },
  reviewOn: { type: Date, default: null },
  closedOn: Date,
  closedReason: { type: String, default: '', maxlength: 300 },

  createdByName: { type: String, default: '' },
  updatedByName: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, studentId: 1 }, { unique: true });
schema.index({ schoolId: 1, state: 1, reviewOn: 1 });

module.exports = mongoose.models.SupportPlan || mongoose.model('SupportPlan', schema);
