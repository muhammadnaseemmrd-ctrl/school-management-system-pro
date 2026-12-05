// Somebody other than the family paying a student's fees, and the terms they will pay on.
//
// An employer, a ministry, a trust or a scholarship fund. The reason this is a record rather than
// a note is that sponsors pay in arrears against an invoice addressed to them, often only for part
// of the fee and often only if the student stays enrolled — so the student's account is not simply
// settled, and the school is carrying a receivable against an organisation rather than a family.
//
// Getting that wrong is what produces a student barred from an exam over a fee their sponsor was
// always going to pay late.
const mongoose = require('../lib/pgdoc');

const heSponsorSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  name: { type: String, required: true, trim: true },
  kind: { type: String, enum: ['employer', 'government', 'trust', 'scholarship', 'family-other', 'other'], default: 'other' },
  contactName: { type: String, default: '', trim: true },
  email: { type: String, default: '', trim: true },
  phone: { type: String, default: '', trim: true },
  address: { type: String, default: '' },
  ntn: { type: String, default: '', trim: true },

  // Billing terms, because a sponsor's thirty days is the school's cash-flow problem.
  payDays: { type: Number, default: 30 },
  invoiceTo: { type: String, enum: ['sponsor', 'student'], default: 'sponsor' },
  poRequired: { type: Boolean, default: false },

  state: { type: String, enum: ['Active', 'Suspended', 'Ended'], default: 'Active', index: true },
  note: { type: String, default: '' },
}, { timestamps: true });

heSponsorSchema.index({ schoolId: 1, name: 1 });

module.exports = mongoose.model('HeSponsor', heSponsorSchema);
