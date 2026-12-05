// The tax rules a school is actually subject to, which are not the same in every province.
//
// Sales tax on services in Pakistan is provincial — Sindh, Punjab, KP and Balochistan each have
// their own authority, their own rate and their own registration number — and income tax
// withholding is federal. A school in Karachi and one in Lahore file to different people. So a
// regime is a named set of rules with the authority attached, and a school can hold more than one
// because a group with campuses in two provinces genuinely is subject to both.
//
// Nothing here files a return or talks to FBR. It records what the rules are, applies them to a
// document, and produces the figures somebody takes to an accountant.
const mongoose = require('../lib/pgdoc');

const acTaxRegimeSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  code: { type: String, required: true, trim: true },        // SRB-SST, PRA-SST, FBR-WHT
  title: { type: String, required: true, trim: true },
  kind: { type: String, enum: ['sales', 'withholding', 'income', 'other'], default: 'sales', index: true },

  authority: { type: String, default: '', trim: true },      // Sindh Revenue Board, FBR
  level: { type: String, enum: ['federal', 'provincial', 'local'], default: 'provincial' },
  province: { type: String, default: '', trim: true },
  registrationNo: { type: String, default: '', trim: true }, // the school's own NTN or STRN

  // A rate with the day it took effect, because a rate change is not retroactive and a document
  // has to be taxed at the rate in force when it was issued.
  rates: [{
    percent: { type: Number, default: 0 },
    effectiveFrom: { type: String, default: '' },
    effectiveTo: { type: String, default: '' },
    note: { type: String, default: '' },
  }],

  // What it applies to. Empty means everything the school charges for.
  appliesTo: [{ type: String, trim: true }],                 // tuition, transport, hostel, store, services

  // How the tax sits against the price: added on top, or already inside it.
  inclusive: { type: Boolean, default: false },

  // How the filing period runs, so the compliance calendar can work out when it is due.
  filing: {
    every: { type: String, enum: ['month', 'quarter', 'year'], default: 'month' },
    dueDayOfMonth: { type: Number, default: 15 },
    note: { type: String, default: '' },
  },

  state: { type: String, enum: ['Active', 'Ended'], default: 'Active', index: true },
  note: { type: String, default: '' },
  addedByName: { type: String, default: '' },
}, { timestamps: true });

acTaxRegimeSchema.index({ schoolId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('AcTaxRegime', acTaxRegimeSchema);
