// What the school has agreed to provide: this child, this service, this often, for this long.
//
// It exists so that "we said forty minutes of speech therapy a week" is a record rather than a
// memory, and so that the sessions actually delivered can be counted against it. That comparison
// is the whole point: a support plan that promises a service nobody delivers is worse than one
// that promises nothing, because the family stopped looking elsewhere.
const mongoose = require('../lib/pgdoc');

const serviceCommitmentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupportPlan', default: null, index: true },

  service: { type: String, required: true, trim: true },      // one of SpecialistProvider.SERVICES
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SpecialistProvider', default: null },

  // How often, in the plainest form that can be counted.
  sessionsPer: { type: String, enum: ['week', 'fortnight', 'month', 'term'], default: 'week' },
  sessionsCount: { type: Number, default: 1 },
  minutesEach: { type: Number, default: 30 },
  groupSize: { type: Number, default: 1 },                     // 1 is one-to-one

  startsOn: { type: String, default: '', trim: true },
  endsOn: { type: String, default: '', trim: true },

  // Where the money comes from, so the funding report is not guesswork.
  fundingId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupportFunding', default: null },

  // Whether the family agreed to an outside referral, and when (INC-117).
  referralOut: { type: Boolean, default: false },
  familyAuthorisedOn: { type: String, default: '', trim: true },
  familyAuthorisedNote: { type: String, default: '' },

  state: { type: String, enum: ['Agreed', 'Paused', 'Ended'], default: 'Agreed', index: true },
  note: { type: String, default: '' },
  agreedByName: { type: String, default: '' },
}, { timestamps: true });

serviceCommitmentSchema.index({ schoolId: 1, studentId: 1, service: 1 });
serviceCommitmentSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('ServiceCommitment', serviceCommitmentSchema);
