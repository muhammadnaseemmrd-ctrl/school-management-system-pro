// A learner's own collection of work, and who is allowed to see it.
//
// The privacy design is the whole of this model. A portfolio holds a child's photographs, voice
// recordings and writing, and the default has to be that nobody sees it — not the class, not other
// families, not a public link. Every widening is a deliberate act with a record.
//
// Two decisions worth stating. A share link **expires**, because a link to a child's work that
// works forever is a link that outlives the reason it was made. And a guardian's visibility is a
// **window**, because a learner who reaches adulthood, or who has a reason not to show a parent a
// piece of reflective writing, should not have that decided by a flag set when they were eleven.
const mongoose = require('../lib/pgdoc');

const portfolioSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  studentName: { type: String, default: '' },

  title: { type: String, default: '', trim: true },
  about: { type: String, default: '' },
  kind: { type: String, enum: ['general', 'capstone', 'internship', 'skills'], default: 'general', index: true },

  // Who may see the portfolio as a whole. Per-entry labels can only narrow this, never widen it.
  visibleTo: { type: String, enum: ['owner', 'teachers', 'guardians', 'school', 'link'], default: 'owner', index: true },

  // A guardian's view is a window, not a permanent right.
  guardianWindow: {
    from: { type: String, default: '', trim: true },
    to: { type: String, default: '', trim: true },
    note: { type: String, default: '' },
  },

  // A share link that expires, with its own token. Revoking is setting `revokedAt`, so a link that
  // was handed out can be seen to have existed.
  shares: [{
    token: { type: String, default: '' },
    label: { type: String, default: '', trim: true },         // 'University application'
    expiresOn: { type: String, default: '', trim: true },
    createdOn: { type: String, default: '', trim: true },
    createdByName: { type: String, default: '' },
    revokedAt: { type: Date },
    revokedReason: { type: String, default: '' },
    views: { type: Number, default: 0 },
  }],

  state: { type: String, enum: ['Active', 'Archived'], default: 'Active', index: true },

  // A learner may ask for their portfolio to be removed. It is not instant, because a school has
  // records it must keep for a period, and it is not refused, because the work is theirs.
  deletionRequestedOn: { type: String, default: '', trim: true },
  deletionRequestedReason: { type: String, default: '' },
  deletionDueOn: { type: String, default: '', trim: true },
  deletionHeldReason: { type: String, default: '' },
}, { timestamps: true });

portfolioSchema.index({ schoolId: 1, studentId: 1 }, { unique: true });

module.exports = mongoose.model('Portfolio', portfolioSchema);
