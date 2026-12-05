// A speech therapist, occupational therapist, physiotherapist or other specialist, and what they
// are approved to do.
//
// `scope` exists because a provider working outside their qualification is a safeguarding problem,
// not an administrative one. A session can only be recorded against a service that is inside the
// provider's approved scope, checked on the server.
//
// `caseAccess` is the other half: an outside therapist is given the parts of a case they need and
// not the whole file (INC-116). The default is the narrowest setting, so a provider added in a
// hurry sees less rather than more.
const mongoose = require('../lib/pgdoc');

const SERVICES = ['speech', 'occupational', 'physio', 'behaviour', 'counselling', 'hearing', 'vision', 'mobility', 'other'];

const specialistProviderSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  name: { type: String, required: true, trim: true },
  // In-house staff, or an outside practice the school refers to.
  kind: { type: String, enum: ['Staff', 'External'], default: 'External', index: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  organisation: { type: String, default: '', trim: true },
  phone: { type: String, default: '', trim: true },
  email: { type: String, default: '', trim: true },

  // What they are qualified for, and until when. A lapsed registration stops them being bookable
  // rather than being noticed at an inspection.
  qualification: { type: String, default: '', trim: true },
  registrationBody: { type: String, default: '', trim: true },
  registrationNo: { type: String, default: '', trim: true },
  registrationExpires: { type: String, default: '', trim: true },   // YYYY-MM-DD

  scope: [{ type: String, enum: SERVICES }],

  // What of a case they may read. Never the whole plan by default.
  caseAccess: { type: String, enum: ['adjustments-only', 'plan-goals', 'full-case'], default: 'adjustments-only' },

  state: { type: String, enum: ['Active', 'Suspended', 'Ended'], default: 'Active', index: true },
  note: { type: String, default: '' },
  addedByName: { type: String, default: '' },
}, { timestamps: true });

specialistProviderSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('SpecialistProvider', specialistProviderSchema);
module.exports.SERVICES = SERVICES;
