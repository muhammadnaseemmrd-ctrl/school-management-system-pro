// A request for money for one child's access, and what was decided.
//
// A refused request is kept, with its reason. That is the point of the table: a school that can
// only report what it bought cannot answer the question it is actually asked, which is what it
// could not provide. The unmet-need report is built from the refusals, and it is reported in
// totals with small groups suppressed so it cannot name a child (INC-175).
//
// `familyPays` exists so that what a family is being asked to cover is written down before they
// are asked, rather than appearing on a bill (INC-174).
const mongoose = require('../lib/pgdoc');

const supportSpendSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  fundingId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupportFunding', default: null, index: true },

  // Who it is for. A request may be for the school rather than a child — a ramp, a hearing loop.
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
  forSchool: { type: Boolean, default: false },

  what: { type: String, required: true, trim: true },
  kind: { type: String, enum: ['device', 'service', 'adaptation', 'transport', 'material', 'training', 'other'], default: 'other', index: true },
  amount: { type: Number, default: 0 },
  familyPays: { type: Number, default: 0 },
  note: { type: String, default: '' },

  // Asked for, then decided by somebody else. The same separation the rest of the product uses.
  requestedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  requestedByName: { type: String, default: '' },
  requestedOn: { type: String, default: '', trim: true },

  state: { type: String, enum: ['Requested', 'Authorised', 'Refused', 'Delivered', 'Withdrawn'], default: 'Requested', index: true },
  decidedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  decidedByName: { type: String, default: '' },
  decidedOn: { type: String, default: '', trim: true },
  // Why not. Required when refusing, because "no" without a reason cannot be reported on.
  reason: { type: String, default: '' },

  // What it turned into, so an invoice can be matched against something that happened.
  deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistiveDevice', default: null },
  commitmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceCommitment', default: null },
  invoiceRef: { type: String, default: '', trim: true },
  invoiceAmount: { type: Number, default: 0 },
  invoiceMatchedOn: { type: String, default: '', trim: true },
  invoiceMatchNote: { type: String, default: '' },
}, { timestamps: true });

supportSpendSchema.index({ schoolId: 1, state: 1 });
supportSpendSchema.index({ schoolId: 1, kind: 1 });

module.exports = mongoose.model('SupportSpend', supportSpendSchema);
