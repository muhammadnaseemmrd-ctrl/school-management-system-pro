// A piece of equipment the school owns: a hearing aid, a tablet with communication software, a
// magnifier, a standing frame, a laptop with a screen reader.
//
// INC-142 says custody without invasive person tracking, and that shaped this schema more than
// anything else. There is **no field for where the device is right now**, because a device issued
// to a child is a proxy for the child, and a product that records one records the other. What is
// recorded is who signed for it and when — custody, which is an accountability record about an
// adult decision — and a `baseLocation`, which is a cupboard rather than a person.
//
// Nothing here may be fed from a tracker, a beacon or a location service. The existing refusal of
// anything biometric is the same principle: the school's legitimate need is to know who has the
// equipment, not where the child carrying it has been.
const mongoose = require('../lib/pgdoc');

const assistiveDeviceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  campusId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campus' },

  assetTag: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, default: '', trim: true },       // hearing, vision, communication, mobility, access
  make: { type: String, default: '', trim: true },
  model: { type: String, default: '', trim: true },
  serial: { type: String, default: '', trim: true },

  // What it works with, and how it has been set up for the person using it (INC-140). Written
  // down because a device reset to factory settings has lost months of a child's vocabulary.
  compatibility: { type: String, default: '' },
  personalisation: { type: String, default: '' },

  // A cupboard, a room, a store. Never a person's whereabouts.
  baseLocation: { type: String, default: '', trim: true },

  // Who has it now, from the open loan. Kept here only so a list can be drawn; DeviceLoan is the
  // authority and the history.
  heldByKind: { type: String, enum: ['', 'store', 'student', 'staff', 'repair'], default: 'store' },
  heldByName: { type: String, default: '' },
  currentLoanId: { type: mongoose.Schema.Types.ObjectId, ref: 'DeviceLoan', default: null },

  // Keeping it working.
  servicedOn: { type: String, default: '', trim: true },
  serviceEveryMonths: { type: Number, default: 12 },
  serviceDueOn: { type: String, default: '', trim: true },
  replaceOn: { type: String, default: '', trim: true },
  isSpare: { type: Boolean, default: false, index: true },    // the pool a fault is covered from

  // Where the money came from (INC-146).
  fundingId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupportFunding', default: null },
  purchaseOrderRef: { type: String, default: '', trim: true },
  cost: { type: Number, default: 0 },

  state: { type: String, enum: ['Available', 'OnLoan', 'InRepair', 'Retired', 'Lost'], default: 'Available', index: true },
  note: { type: String, default: '' },
  addedByName: { type: String, default: '' },
}, { timestamps: true });

assistiveDeviceSchema.index({ schoolId: 1, assetTag: 1 }, { unique: true });
assistiveDeviceSchema.index({ schoolId: 1, state: 1 });

module.exports = mongoose.model('AssistiveDevice', assistiveDeviceSchema);
