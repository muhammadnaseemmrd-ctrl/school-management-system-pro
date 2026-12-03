// Something a director did while using somebody else's account, held until that person agrees to it.
//
// The whole point of this record is that the change has NOT happened. The request is kept exactly as it arrived and
// replayed only once the account's owner approves it — so approving is the moment the change becomes real, and
// rejecting leaves no trace in the school's records at all.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId },
  directorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  directorName: { type: String, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },   // the person who must agree
  userRole: { type: String, required: true },

  method: { type: String, required: true },
  path: { type: String, required: true, maxlength: 500 },             // as it arrived, without /api
  body: { type: mongoose.Schema.Types.Mixed, default: {} },
  summary: { type: String, default: '', maxlength: 200 },             // one sentence a person can judge
  area: { type: String, default: '' },                                // which part of the school it touches

  state: { type: String, enum: ['waiting', 'approved', 'rejected', 'failed', 'withdrawn'], default: 'waiting' },
  decidedAt: Date,
  decidedByName: { type: String, default: '' },
  rejectReason: { type: String, default: '', maxlength: 300 },
  resultStatus: { type: Number, default: null },                      // what the replay answered
  resultMessage: { type: String, default: '', maxlength: 500 },
}, { timestamps: true });

schema.index({ schoolId: 1, userId: 1, state: 1, createdAt: -1 });
schema.index({ sessionId: 1 });

module.exports = mongoose.models.PendingChange || mongoose.model('PendingChange', schema);
