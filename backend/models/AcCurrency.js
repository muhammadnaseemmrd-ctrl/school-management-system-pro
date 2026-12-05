// A currency the school holds money in, and what one unit of it was worth on a given day.
//
// Most schools here need one currency and should not be made to think about this. The ones that
// need it are the schools taking fees from families abroad, or paying an overseas supplier, and
// for them the wrong answer is to convert at today's rate and forget: a fee billed in September at
// one rate and paid in March at another has produced a real gain or loss, and an account that
// quietly absorbs it stops reconciling.
//
// So a rate is stored with the day it applies to and never overwritten. Yesterday's conversion has
// to stay reproducible, because somebody will ask why the two figures differ.
const mongoose = require('../lib/pgdoc');

const acCurrencySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  code: { type: String, required: true, trim: true, uppercase: true },   // PKR, USD, GBP, AED
  name: { type: String, default: '', trim: true },
  symbol: { type: String, default: '', trim: true },
  // How many minor units in one major. Two for rupees and dollars, nought for yen, three for dinar.
  decimals: { type: Number, default: 2 },

  // Exactly one currency per school is the one its books are kept in. Everything is reported in it.
  isBase: { type: Boolean, default: false, index: true },
  active: { type: Boolean, default: true, index: true },
  note: { type: String, default: '' },
}, { timestamps: true });

acCurrencySchema.index({ schoolId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('AcCurrency', acCurrencySchema);
