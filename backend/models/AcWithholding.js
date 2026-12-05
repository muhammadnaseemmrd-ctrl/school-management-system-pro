// A certificate saying tax was withheld from a payment and handed to the revenue authority.
//
// A school paying a supplier or a visiting examiner withholds income tax and gives them a
// certificate; without it the payee cannot claim the credit, so the school has effectively taken
// money from them twice. That makes this a document somebody is owed, not a bookkeeping entry —
// which is why it has a serial, a state and a record of being handed over.
const mongoose = require('../lib/pgdoc');

const acWithholdingSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  regimeId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcTaxRegime', default: null },

  serial: { type: String, required: true, trim: true },
  payeeName: { type: String, required: true, trim: true },
  payeeNtn: { type: String, default: '', trim: true },
  payeeKind: { type: String, enum: ['supplier', 'staff', 'contractor', 'landlord', 'other'], default: 'supplier' },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },

  onDate: { type: String, required: true, trim: true },
  grossAmount: { type: Number, default: 0 },
  percent: { type: Number, default: 0 },
  withheldAmount: { type: Number, default: 0 },
  netPaid: { type: Number, default: 0 },
  section: { type: String, default: '', trim: true },        // the section of the Ordinance it is under
  currency: { type: String, default: 'PKR', trim: true },

  // Paid over to the authority, and when. Withholding tax a school kept is the school's debt.
  depositedOn: { type: String, default: '', trim: true },
  depositRef: { type: String, default: '', trim: true },

  // Given to the payee, who needs it.
  issuedOn: { type: String, default: '', trim: true },
  issuedByName: { type: String, default: '' },

  journalId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcJournal', default: null },
  state: { type: String, enum: ['Draft', 'Issued', 'Deposited', 'Void'], default: 'Draft', index: true },
  voidReason: { type: String, default: '' },
  note: { type: String, default: '' },
}, { timestamps: true });

acWithholdingSchema.index({ schoolId: 1, serial: 1 }, { unique: true });
acWithholdingSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('AcWithholding', acWithholdingSchema);
