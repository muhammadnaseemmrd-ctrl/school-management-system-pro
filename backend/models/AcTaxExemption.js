// A reason a particular charge, or a particular family, is not taxed.
//
// Kept as a record with evidence and an expiry rather than a flag on an invoice, because "why was
// this one not taxed" is the first question anybody auditing a return asks, and a flag cannot
// answer it. An exemption that has run out stops applying on its own, so a certificate nobody
// renewed does not keep exempting charges for another year.
const mongoose = require('../lib/pgdoc');

const acTaxExemptionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  regimeId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcTaxRegime', required: true, index: true },

  // Either a whole category of charge, or one family, or one student.
  scope: { type: String, enum: ['category', 'student', 'payer'], default: 'category' },
  category: { type: String, default: '', trim: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
  payerName: { type: String, default: '', trim: true },

  reason: { type: String, required: true, trim: true },
  // The piece of paper this rests on. An exemption with no evidence is a decision somebody will
  // have to defend from memory.
  certificateRef: { type: String, default: '', trim: true },
  evidenceFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile', default: null },

  effectiveFrom: { type: String, default: '', trim: true },
  effectiveTo: { type: String, default: '', trim: true },

  approvedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedByName: { type: String, default: '' },
  state: { type: String, enum: ['Active', 'Revoked'], default: 'Active', index: true },
}, { timestamps: true });

acTaxExemptionSchema.index({ schoolId: 1, regimeId: 1, state: 1 });

module.exports = mongoose.model('AcTaxExemption', acTaxExemptionSchema);
