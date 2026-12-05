// One piece of work in a learner's portfolio.
//
// `declaredOwn` is not a formality. A portfolio is the thing a learner shows a university or an
// employer, and uploading somebody else's work into it is the kind of mistake that follows a
// person. So an entry cannot be published without the learner saying whose work it is, and where
// it is partly somebody else's, saying what and whose.
//
// A draft is private to the learner whatever the portfolio's setting says. Reflective writing in
// progress is not something to have read over your shoulder.
const mongoose = require('../lib/pgdoc');

const portfolioEntrySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  portfolioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Portfolio', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },

  title: { type: String, required: true, trim: true },
  body: { type: String, default: '' },
  reflection: { type: String, default: '' },                  // what they would do differently

  // What it is made of. Files point at StoredFile; nothing is copied.
  attachments: [{
    storedFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
    name: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    // A photograph of a child is different from a PDF of their essay, and the label is what lets a
    // share link leave the photographs out.
    privacy: { type: String, enum: ['work', 'shows-face', 'shows-voice', 'shows-others'], default: 'work' },
    altText: { type: String, default: '' },
  }],

  outcomeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome' }],
  activityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Activity', default: null },
  skills: [{ type: String, trim: true }],

  // Whose work it is.
  declaredOwn: { type: Boolean, default: false },
  sourcesNote: { type: String, default: '' },                 // what in it is somebody else's

  state: { type: String, enum: ['Draft', 'Published'], default: 'Draft', index: true },
  publishedOn: { type: String, default: '', trim: true },

  // A teacher's comment, which the learner can see. Not a mark: a portfolio is not a gradebook,
  // and putting a number on it would make it one.
  comments: [{
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    text: { type: String, default: '' },
    visibleToGuardian: { type: Boolean, default: false },
  }],
}, { timestamps: true });

portfolioEntrySchema.index({ schoolId: 1, portfolioId: 1, state: 1 });

module.exports = mongoose.model('PortfolioEntry', portfolioEntrySchema);
