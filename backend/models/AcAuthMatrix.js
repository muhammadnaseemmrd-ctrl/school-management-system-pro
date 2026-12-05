// Who may authorise a payment, up to how much, and who has to agree above that.
//
// The product already enforces "whoever prepares a thing does not approve it" in eleven places.
// This is the next question, which a school with more than one administrator asks immediately:
// the office manager can sign off a stationery bill, the principal is needed for a salary run,
// and above some figure two people have to agree.
//
// A rule with no ceiling is the dangerous case, so `maxAmount` of 0 means no limit and has to be
// set deliberately. The matrix is read by the approval paths rather than being advisory, because
// a limit nobody enforces is a note in a drawer.
const mongoose = require('../lib/pgdoc');

const acAuthMatrixSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  // What kind of outgoing this covers.
  kind: { type: String, enum: ['supplier-bill', 'payroll', 'refund', 'petty-cash', 'transfer', 'any'], default: 'any', index: true },

  // Who. A role, or one named person when a school wants it that specific.
  role: { type: String, enum: ['admin', 'principal', 'accountant', 'director'], default: 'admin' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  userName: { type: String, default: '' },

  minAmount: { type: Number, default: 0 },
  maxAmount: { type: Number, default: 0 },          // 0 means no ceiling, and has to be chosen
  currency: { type: String, default: 'PKR', trim: true },

  // How many separate people have to agree at this level. Two is the usual answer above a figure.
  approversNeeded: { type: Number, default: 1 },

  active: { type: Boolean, default: true, index: true },
  note: { type: String, default: '' },
  setByName: { type: String, default: '' },
}, { timestamps: true });

acAuthMatrixSchema.index({ schoolId: 1, kind: 1, active: 1 });

module.exports = mongoose.model('AcAuthMatrix', acAuthMatrixSchema);
