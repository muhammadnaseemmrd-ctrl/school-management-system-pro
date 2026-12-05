// How a child communicates, written so that staff can act on it without being told why.
//
// This follows the same line the support plans already draw: what to do is not private, and the
// reason is. A teacher needs to know that a child answers by pointing at a board and that a yes
// looks like a raised hand — they do not need the diagnosis to do that well. So `methods`,
// `greeting`, `yes`, `no` and `distress` are staff-facing, and `why` sits beside them under the
// same family consent as a support plan.
//
// INC-062 is a rule rather than a field: voice output is one accepted way to answer, never the
// only one. Nothing here can be set to make speech compulsory, and the exam and assignment code
// reads `acceptedResponses` rather than assuming a voice.
const mongoose = require('../lib/pgdoc');

// How somebody takes in and gives out meaning. Deliberately not a diagnosis list.
const METHODS = [
  'speech', 'sign-psl', 'sign-other', 'lip-reading', 'writing', 'typing',
  'symbol-board', 'picture-cards', 'communication-book', 'aac-device',
  'eye-pointing', 'gesture', 'interpreter', 'braille', 'tactile',
];

// What a person may answer with. An exam or an assignment accepts any of these; no single one is
// ever required.
const RESPONSES = ['spoken', 'written', 'typed', 'signed', 'symbol', 'scribe', 'recorded-audio', 'demonstration'];

const commPassportSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  studentName: { type: String, default: '' },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupportPlan', default: null },

  // ── what staff are told ──
  methods: [{ type: String, enum: METHODS }],
  preferred: { type: String, enum: METHODS, default: '' },
  acceptedResponses: [{ type: String, enum: RESPONSES }],
  greeting: { type: String, default: '', trim: true },        // 'Say my name first, then wait.'
  yes: { type: String, default: '', trim: true },
  no: { type: String, default: '', trim: true },
  distress: { type: String, default: '', trim: true },        // what it looks like, and what helps
  helps: { type: String, default: '' },
  avoid: { type: String, default: '' },
  languages: [{ type: String, trim: true }],
  interpreterLanguage: { type: String, default: '', trim: true },

  // Low-tech aids, which are the ones most schools actually use.
  aids: [{
    kind: { type: String, default: '', trim: true },          // visual schedule, symbol board, cards
    detail: { type: String, default: '', trim: true },
    whereKept: { type: String, default: '', trim: true },     // a place, never a person's whereabouts
  }],

  // A device, if there is one, and who services it. Instructions a member of staff can follow
  // without guessing, because a device nobody can switch on is a device the child does not have.
  deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistiveDevice', default: null },
  deviceNotes: { type: String, default: '' },

  // ── private to the family and the people named on the plan ──
  why: { type: String, default: '' },

  // The family agreed to this being written down and shown to staff.
  consentGiven: { type: Boolean, default: false },
  consentNote: { type: String, default: '' },
  consentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consent', default: null },

  // Staff say they have read it. Not a formality: a passport nobody has read is a document, not a
  // support, and the unread list is what a head of year chases.
  acknowledgements: [{
    staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    staffName: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    term: { type: String, default: '', trim: true },          // acknowledged for this term (INC-158)
  }],

  // The family reads it back and says whether it is still right (INC-061).
  familyReviewedOn: { type: String, default: '', trim: true },
  familyReviewNote: { type: String, default: '' },
  reviewOn: { type: String, default: '', trim: true },

  state: { type: String, enum: ['Draft', 'Active', 'Closed'], default: 'Draft', index: true },
  createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdByName: { type: String, default: '' },
  updatedByName: { type: String, default: '' },
}, { timestamps: true });

commPassportSchema.index({ schoolId: 1, studentId: 1 }, { unique: true });
commPassportSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('CommPassport', commPassportSchema);
module.exports.METHODS = METHODS;
module.exports.RESPONSES = RESPONSES;
