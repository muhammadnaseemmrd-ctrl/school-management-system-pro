// The one Drive the platform owner has connected, so schools can read the books in it.
//
// There is a single row of this: it belongs to Aulensia, not to any school. The service account's key is sealed
// and never read back out to anybody — only the server opens it, only to fetch a file a school asked for.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  enabled: { type: Boolean, default: false },
  label: { type: String, default: 'Book library', maxlength: 80 },
  rootFolderId: { type: String, default: '', maxlength: 120 },
  rootName: { type: String, default: '' },
  serviceAccount: { type: String, default: '' },        // the robot's address, safe to show
  sealedKey: { type: String, default: '' },             // its private key, sealed; never returned
  allowDownload: { type: Boolean, default: true },
  note: { type: String, default: '', maxlength: 500 },  // shown to schools above the list
  lastCheckedAt: Date,
  lastCheckOk: { type: Boolean, default: null },
  lastCheckMessage: { type: String, default: '' },
  updatedByName: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.models.BookLibrary || mongoose.model('BookLibrary', schema);
