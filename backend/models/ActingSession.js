// A spell during which a group director is using a school account as if they were its owner.
//
// This exists because a director otherwise cannot see inside a school at all, which is the right default. Opening
// that door for a while is a serious thing, so the door is recorded: who opened it, whose account, when, why, and
// when it closed. The person whose account it is is told at the time, not afterwards.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  directorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  directorName: { type: String, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },   // whose account is being used
  userRole: { type: String, required: true },
  userName: { type: String, default: '' },
  reason: { type: String, default: '', maxlength: 300 },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date, default: null },
  endedBy: { type: String, default: '' },        // 'director', 'user', 'timeout'
  reads: { type: Number, default: 0 },           // how much was looked at
  blockedReads: { type: Number, default: 0 },    // and how often the closed doors were tried
  changes: { type: Number, default: 0 },
}, { timestamps: true });

schema.index({ schoolId: 1, userId: 1, endedAt: 1 });
schema.index({ organizationId: 1, startedAt: -1 });

module.exports = mongoose.models.ActingSession || mongoose.model('ActingSession', schema);
