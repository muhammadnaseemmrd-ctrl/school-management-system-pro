// What one sponsor has agreed to pay for one student, and on what condition.
//
// The conditions are the point. A sponsorship that lapses if the student's attendance drops, or
// that covers tuition but not the hostel, or that stops after two terms, is the normal case — and
// a school that records only the amount will bill the wrong party and then chase the wrong person.
//
// `coversCategories` empty means everything. `conditionNote` is free text because the conditions
// are written by somebody else and cannot be enumerated.
const mongoose = require('../lib/pgdoc');

const heSponsorAwardSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  sponsorId: { type: mongoose.Schema.Types.ObjectId, ref: 'HeSponsor', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },

  reference: { type: String, default: '', trim: true },      // the sponsor's own award number
  // Either a share of the bill or a fixed amount per term, never both.
  percent: { type: Number, default: 0 },
  amountPerTerm: { type: Number, default: 0 },
  currency: { type: String, default: 'PKR', trim: true },
  coversCategories: [{ type: String, trim: true }],

  fromTerm: { type: String, default: '', trim: true },
  toTerm: { type: String, default: '', trim: true },
  termsRemaining: { type: Number, default: 0 },

  conditionNote: { type: String, default: '' },
  poNumber: { type: String, default: '', trim: true },

  // Suspended means the sponsor has stopped paying but the award has not formally ended, which is
  // the state a school actually finds itself in and has nowhere to record.
  state: { type: String, enum: ['Active', 'Suspended', 'Ended'], default: 'Active', index: true },
  stateReason: { type: String, default: '' },
  agreedByName: { type: String, default: '' },
}, { timestamps: true });

heSponsorAwardSchema.index({ schoolId: 1, studentId: 1, state: 1 });
heSponsorAwardSchema.index({ schoolId: 1, sponsorId: 1 });

module.exports = mongoose.model('HeSponsorAward', heSponsorAwardSchema);
