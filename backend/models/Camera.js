// A camera the school already owns, and how the bridge on the school's own machine reaches it (PRD E34).
//
// The password is deliberately absent. It is typed into the bridge's file on the school's machine and never sent
// here, so losing this database loses nobody's camera.
const mongoose = require('../lib/pgdoc');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  pilotId: { type: mongoose.Schema.Types.ObjectId, required: true },
  deviceId: { type: mongoose.Schema.Types.ObjectId, required: true },   // the DeviceIntegration that holds its key
  name: { type: String, required: true, maxlength: 100 },
  location: { type: String, default: '', maxlength: 120 },
  classId: { type: mongoose.Schema.Types.ObjectId, default: null },     // which room, when it watches one
  brand: { type: String, required: true },
  host: { type: String, required: true, maxlength: 120 },               // the camera's or the DVR's address on the school network
  port: { type: Number, default: 554 },
  channel: { type: Number, default: 1 },                                // on a DVR, the socket the analog camera is plugged into
  stream: { type: String, enum: ['main', 'sub'], default: 'sub' },
  transport: { type: String, enum: ['tcp', 'udp'], default: 'tcp' },
  customUrl: { type: String, default: '', maxlength: 400 },             // when the maker is not listed
  analog: { type: Boolean, default: false },                            // an old camera reached through a DVR
  watch: { type: [String], default: ['fall', 'tamper'] },               // what the bridge should look for
  sensitivity: { type: Number, default: 0.6, min: 0.1, max: 0.95 },     // below this the bridge keeps quiet
  alertRoles: { type: [String], default: ['admin', 'nurse'] },
  quietNote: { type: String, default: '', maxlength: 300 },
  status: { type: String, enum: ['Active', 'Paused', 'Retired'], default: 'Active' },
  lastEventAt: { type: Date, default: null },
  createdByName: { type: String, default: '' },
}, { timestamps: true });

schema.index({ schoolId: 1, status: 1 });
schema.index({ schoolId: 1, deviceId: 1 });

module.exports = mongoose.models.Camera || mongoose.model('Camera', schema);
