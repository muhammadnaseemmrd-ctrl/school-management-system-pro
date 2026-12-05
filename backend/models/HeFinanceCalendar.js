// How much of a term's fee a student gets back if they leave in week three.
//
// Universities publish this as a table before the term starts, and it is the single most disputed
// number in higher-education finance. A school that works it out case by case will be accused of
// treating two students differently, and will usually be right to be accused.
//
// So it is a published, dated table: withdraw by this day, get back this share. The calculation
// reads the table rather than taking a percentage from whoever is at the counter.
const mongoose = require('../lib/pgdoc');

const heFinanceCalendarSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },

  term: { type: String, required: true, trim: true },        // Spring 2027
  title: { type: String, default: '', trim: true },
  termStartsOn: { type: String, required: true, trim: true },
  termEndsOn: { type: String, default: '', trim: true },

  // Dated bands, in order. The first band whose `byDate` has not passed is the one that applies.
  bands: [{
    byDate: { type: String, default: '' },                   // withdraw on or before this day
    refundPercent: { type: Number, default: 0 },
    label: { type: String, default: '' },                    // 'Before teaching starts'
  }],

  // What is never refunded, whenever somebody leaves. Said separately so it cannot be mistaken
  // for part of the refundable fee.
  nonRefundable: [{
    category: { type: String, default: '', trim: true },      // admission fee, security deposit
    note: { type: String, default: '' },
  }],

  // Published, and then frozen. A refund table edited mid-term is the thing students take to a
  // regulator, so a change after publication is a new version.
  state: { type: String, enum: ['Draft', 'Published', 'Superseded'], default: 'Draft', index: true },
  publishedOn: { type: String, default: '', trim: true },
  publishedByName: { type: String, default: '' },
  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: 'HeFinanceCalendar', default: null },
  note: { type: String, default: '' },
}, { timestamps: true });

heFinanceCalendarSchema.index({ schoolId: 1, term: 1, state: 1 });

module.exports = mongoose.model('HeFinanceCalendar', heFinanceCalendarSchema);
