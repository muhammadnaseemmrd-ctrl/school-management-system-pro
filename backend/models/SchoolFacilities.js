// What the school itself can offer a child who needs more than the usual.
//
// This is about the building and the staff, not about any child. It is deliberately readable by admissions, so a
// family asking "can you take my son, he uses a wheelchair" gets an honest answer rather than a hopeful one.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
  has: { type: [String], default: [] },                       // ids from the facilities catalogue
  notes: { type: mongoose.Schema.Types.Mixed, default: {} },   // facility id -> a line of detail
  statement: { type: String, default: '', maxlength: 2000 },   // what the school says to families, in its own words
  contactName: { type: String, default: '', maxlength: 120 },
  contactEmail: { type: String, default: '', maxlength: 160 },
  contactPhone: { type: String, default: '', maxlength: 40 },
  showToFamilies: { type: Boolean, default: false },
  updatedByName: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.models.SchoolFacilities || mongoose.model('SchoolFacilities', schema);
