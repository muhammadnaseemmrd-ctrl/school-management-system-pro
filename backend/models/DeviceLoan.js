// Who signed for a piece of equipment, in what condition, and what happened when it came back.
//
// The guardian's confirmation is required for a child, and it is required before the loan opens
// rather than chased afterwards (INC-141). A family that has not agreed to be responsible for a
// tablet has not agreed, and a loan recorded without it is a bill waiting to land on them.
//
// This is a custody chain, not a location log: each row says a person took responsibility at a
// time. Where the device physically travels is not recorded, and must not be.
const mongoose = require('../lib/pgdoc');

const deviceLoanSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistiveDevice', required: true, index: true },

  toKind: { type: String, enum: ['student', 'staff', 'repair'], required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  toName: { type: String, default: '' },

  outOn: { type: String, required: true, trim: true },        // YYYY-MM-DD
  dueOn: { type: String, default: '', trim: true },
  conditionOut: { type: String, default: '', trim: true },
  accessoriesOut: [{ type: String, trim: true }],

  // Required for a child before the loan opens.
  guardianConfirmed: { type: Boolean, default: false },
  guardianName: { type: String, default: '' },
  guardianNote: { type: String, default: '' },
  guardianConfirmedOn: { type: String, default: '', trim: true },

  backOn: { type: String, default: '', trim: true },
  conditionBack: { type: String, default: '', trim: true },
  faultReported: { type: String, default: '' },

  state: { type: String, enum: ['Open', 'Returned', 'Overdue', 'Lost'], default: 'Open', index: true },
  issuedByName: { type: String, default: '' },
  takenBackByName: { type: String, default: '' },
}, { timestamps: true });

deviceLoanSchema.index({ schoolId: 1, deviceId: 1, state: 1 });
deviceLoanSchema.index({ schoolId: 1, studentId: 1 });

module.exports = mongoose.model('DeviceLoan', deviceLoanSchema);
