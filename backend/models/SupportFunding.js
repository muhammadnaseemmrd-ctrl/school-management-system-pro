// Where the money for accessibility comes from, and what it has been committed to.
//
// A cost centre rather than a budget line in the general ledger, because the question a school is
// asked — by a grant body, by a parent, by its own board — is "what did you spend on access, and
// what did you fail to provide for want of money". The second half is the one that matters, and
// it is the reason `requests` records refusals with their reason rather than deleting them.
//
// Nothing here moves money. Approved spending is posted through the existing ledger (E23); this
// records the authorisation and what it was for, so an invoice can be matched against a service
// that was actually delivered.
const mongoose = require('../lib/pgdoc');

const SOURCES = ['school', 'grant', 'donation', 'government', 'family', 'zakat', 'other'];

const supportFundingSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  code: { type: String, required: true, trim: true },         // ACCESS-2026, GRANT-SIGHT-01
  title: { type: String, required: true, trim: true },
  source: { type: String, enum: SOURCES, default: 'school', index: true },
  funder: { type: String, default: '', trim: true },

  // A restricted fund may only be spent on what it was given for, and the evidence that a child
  // qualifies is kept so a grant report can be answered (INC-170).
  restricted: { type: Boolean, default: false },
  restrictionNote: { type: String, default: '' },
  eligibilityNote: { type: String, default: '' },

  amount: { type: Number, default: 0 },
  currency: { type: String, default: 'PKR', trim: true },
  startsOn: { type: String, default: '', trim: true },
  endsOn: { type: String, default: '', trim: true },

  state: { type: String, enum: ['Open', 'Closed'], default: 'Open', index: true },
  note: { type: String, default: '' },
  openedByName: { type: String, default: '' },
}, { timestamps: true });

supportFundingSchema.index({ schoolId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('SupportFunding', supportFundingSchema);
module.exports.SOURCES = SOURCES;
