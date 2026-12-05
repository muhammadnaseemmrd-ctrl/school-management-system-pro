// One appointment: what was agreed, what happened, how long it took and where.
//
// There is deliberately no field for a clinical outcome, a diagnosis or a measure of improvement
// (INC-118). A school management system is not a clinical record, and a field called `progress`
// with a number in it would be used as evidence of therapy working — a claim this product cannot
// substantiate and must not appear to. What it records is delivery: happened, did not happen, how
// long, who was there. `note` is for what a practitioner wants the next session to know, and the
// family can see it, which is itself a check on what gets written.
const mongoose = require('../lib/pgdoc');

const STATES = ['Booked', 'Delivered', 'Cancelled', 'Missed', 'Rescheduled'];

const serviceSessionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  commitmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceCommitment', default: null, index: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SpecialistProvider', required: true, index: true },

  service: { type: String, required: true, trim: true },
  onDate: { type: String, required: true, trim: true },        // YYYY-MM-DD, the school's own day
  startsAt: { type: String, default: '', trim: true },         // HH:MM
  minutes: { type: Number, default: 0 },

  // Where and how. A room is booked so two people are not sent to the same one.
  modality: { type: String, enum: ['in-person', 'video', 'phone', 'home-visit'], default: 'in-person' },
  room: { type: String, default: '', trim: true },
  equipment: [{ type: String, trim: true }],

  state: { type: String, enum: STATES, default: 'Booked', index: true },
  // Why it did not happen. Kept because a pattern of missed sessions is the thing a review needs
  // to see, and "the therapist did not come" and "the child was unwell" are not the same problem.
  reason: { type: String, default: '', trim: true },
  reasonSide: { type: String, enum: ['', 'school', 'provider', 'family', 'learner'], default: '' },
  rescheduledToId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceSession', default: null },

  // What the next session should know. Visible to the family.
  note: { type: String, default: '' },

  recordedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  recordedByName: { type: String, default: '' },
}, { timestamps: true });

serviceSessionSchema.index({ schoolId: 1, studentId: 1, onDate: 1 });
serviceSessionSchema.index({ schoolId: 1, providerId: 1, onDate: 1 });
serviceSessionSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('ServiceSession', serviceSessionSchema);
module.exports.STATES = STATES;
