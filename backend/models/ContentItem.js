// One piece of teaching material, and the terms it may be used under.
//
// The bytes are not here. A ContentItem points at a StoredFile the school uploaded, or at a file in
// the shared Drive, or at a plain external link — because the same lesson may use a PDF the school
// owns, a publisher's book it has a licence to read, and a YouTube video it has no rights to at all,
// and those three must not be made to look alike.
//
// Which is the point of this table. The product already holds a publisher's copyrighted series, and
// the question of what may be shown to whom is a licensing question that no amount of code answers
// on its own. So every item carries its licence, its attribution and, where the licence ends, the
// date it ends on — and `usableBy` and `expiresOn` are checked before a download is served rather
// than recorded afterwards. An item whose licence has run out stops being downloadable and keeps
// its record, so a school can see what it has lost rather than finding a gap.
const mongoose = require('../lib/pgdoc');

// What the school may do with it. Named after the permission rather than the legal instrument,
// because the person choosing is a teacher, not a lawyer.
const LICENCES = [
  'owned',            // the school made it
  'public-domain',
  'cc-by',
  'cc-by-sa',
  'cc-by-nc',
  'cc-by-nc-sa',
  'cc-by-nd',
  'licensed',         // bought or granted, terms in licenceNote, usually with an expiry
  'permission',       // the rights holder said yes, in writing, recorded in licenceNote
  'fair-use',         // a judgement the school has made and recorded
  'unknown',          // honest default: visible in the audit, never downloadable
];

// How far an item may travel. Each step is strictly wider than the one before.
const REACH = ['private', 'school', 'learners', 'families', 'public'];

const contentItemSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  campusId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campus' },

  title: { type: String, required: true, trim: true },
  titleUr: { type: String, default: '', trim: true },
  description: { type: String, default: '' },

  // Where the bytes actually are. Exactly one of these is set.
  source: { type: String, enum: ['file', 'drive', 'link', 'text'], required: true, index: true },
  storedFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile', default: null },
  driveFileId: { type: String, default: '', trim: true },
  url: { type: String, default: '', trim: true },
  body: { type: String, default: '' },                 // for source 'text': a note or worked example

  mimeType: { type: String, default: '', trim: true },
  sizeBytes: { type: Number, default: 0 },
  durationSeconds: { type: Number, default: 0 },        // audio and video, for a low-bandwidth warning

  // Where it sits. A folder path is a plain string so it can be renamed in one update, and
  // collections are the many-to-many view of the same items.
  folder: { type: String, default: '/', trim: true },
  collections: [{ type: String, trim: true }],
  topics: [{ type: String, trim: true }],
  outcomeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CurOutcome' }],
  textbookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Textbook', default: null },
  chapterNo: { type: Number, default: 0 },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
  grades: [{ type: String, trim: true }],
  language: { type: String, default: 'en', trim: true },

  // The terms.
  licence: { type: String, enum: LICENCES, default: 'unknown', index: true },
  licenceNote: { type: String, default: '' },
  attribution: { type: String, default: '', trim: true },   // the credit line that must be shown
  rightsHolder: { type: String, default: '', trim: true },
  expiresOn: { type: String, default: '', trim: true },      // YYYY-MM-DD in the school's own day
  usableBy: { type: String, enum: REACH, default: 'school', index: true },
  mayDownload: { type: Boolean, default: false },            // viewing is not the same as keeping

  // What a person who cannot see or hear it needs. Held here rather than in a parallel table so
  // that an item can never be published while its caption lives somewhere else.
  altText: { type: String, default: '', trim: true },
  captionsText: { type: String, default: '' },
  transcript: { type: String, default: '' },
  captionsFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile', default: null },
  accessibilityNote: { type: String, default: '' },
  needsAccessibilityWork: { type: Boolean, default: false, index: true },   // set on save

  // Versions are a chain, not an overwrite, because a lesson tagged to version 2 must not silently
  // start showing version 5. `supersedes` points back; `current` marks the head of the chain.
  version: { type: Number, default: 1 },
  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: 'ContentItem', default: null },
  current: { type: Boolean, default: true, index: true },

  state: { type: String, enum: ['Draft', 'Published', 'Withdrawn'], default: 'Draft', index: true },
  withdrawnReason: { type: String, default: '' },

  uses: { type: Number, default: 0 },                        // how many lessons point at it
  addedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  addedByName: { type: String, default: '' },
}, { timestamps: true });

contentItemSchema.index({ schoolId: 1, state: 1, current: 1 });
contentItemSchema.index({ schoolId: 1, folder: 1 });
contentItemSchema.index({ schoolId: 1, licence: 1, expiresOn: 1 });

module.exports = mongoose.model('ContentItem', contentItemSchema);
module.exports.LICENCES = LICENCES;
module.exports.REACH = REACH;
