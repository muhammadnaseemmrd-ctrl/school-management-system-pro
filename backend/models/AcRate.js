// What one unit of a currency was worth, on one day, in the school's own currency.
//
// Append-only on purpose. A rate that can be edited is a rate that silently changes last month's
// reported figures, and the first anybody knows is an auditor asking why a statement reprinted
// differently. A mistake is corrected by filing a later rate for the same day with
// `supersedes` set, so both are visible and the reason is recorded.
const mongoose = require('../lib/pgdoc');

const acRateSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  code: { type: String, required: true, trim: true, uppercase: true },
  onDate: { type: String, required: true, trim: true },      // YYYY-MM-DD, the school's own day
  // One unit of `code` is worth this many units of the base currency.
  rate: { type: Number, required: true },

  source: { type: String, enum: ['manual', 'bank', 'import'], default: 'manual' },
  sourceNote: { type: String, default: '', trim: true },     // which bank, which sheet

  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: 'AcRate', default: null },
  correctionReason: { type: String, default: '' },

  enteredById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  enteredByName: { type: String, default: '' },
}, { timestamps: true });

acRateSchema.index({ schoolId: 1, code: 1, onDate: 1 });

module.exports = mongoose.model('AcRate', acRateSchema);
