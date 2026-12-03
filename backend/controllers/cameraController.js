// Registering the cameras a school already owns, and handing the school a bridge to run on its own machine
// (PRD E34, the AI roadmap's "safer classrooms").
//
// What this does not do is as important as what it does. The server never holds a camera password, never receives a
// picture or a clip, and never learns who was in frame. The bridge runs on the school's own machine, decides there,
// and sends up one sentence: what it thinks it saw, how sure it is, and the name of the clip it left on the school's
// own disk. A person then reviews it, and the alert is nothing until they do.
const mongoose = require('../lib/pgdoc');
const Camera = require('../models/Camera');
const DeviceIntegration = require('../models/DeviceIntegration');
const SecurityPilot = require('../models/SecurityPilot');
const DeviceEvent = require('../models/DeviceEvent');
const Class = require('../models/Class');
const School = require('../models/School');
const K = require('../utils/security/service');
const CAM = require('../utils/security/cameras');

const { S, Fail, oid, sid } = K;
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const nameOf = (req) => req.actorName || '';
const toId = (v, what) => { const o = oid(v); if (!o) throw new Fail(422, `${what} is not valid.`); return o; };
const run = (label, fn) => S.wrap(`camera ${label}`, fn);   // the house error handler: a Fail becomes its own status, anything else a 500

const view = (c, names) => ({
  id: c._id, name: c.name, location: c.location, classId: c.classId, className: names?.get(String(c.classId)) || '',
  brand: c.brand, brandLabel: CAM.byId(c.brand)?.label || c.brand, host: c.host, port: c.port, channel: c.channel,
  stream: c.stream, transport: c.transport, analog: c.analog, watch: c.watch, sensitivity: c.sensitivity,
  status: c.status, deviceId: c.deviceId, pilotId: c.pilotId, lastEventAt: c.lastEventAt,
  address: CAM.urlFor({ brand: c.brand, host: c.host, port: c.port, channel: c.channel, stream: c.stream, custom: c.customUrl }),
  createdByName: c.createdByName, createdAt: c.createdAt,
});

/* ───────────────────────── what the school can connect ───────────────────────── */

exports.brands = run('brands', async (req, res) => { res.json(CAM.catalogue()); });

/* ───────────────────────── the cameras ───────────────────────── */

exports.list = run('list', async (req, res) => {
  const schoolId = sid(req);
  const cams = await Camera.find({ schoolId }).sort({ createdAt: -1 }).limit(300);
  const names = new Map((await Class.find({ schoolId }).select('standard division')).map((c) => [String(c._id), `${c.standard}-${c.division}`]));
  res.json({ cameras: cams.map((c) => view(c, names)) });
});

const mintKey = () => { const key = K.secretOf(); return { key, hash: K.hashKey(key), prefix: key.slice(3, 11), expires: new Date(Date.now() + 365 * 86400000) }; };

const clean = (b, existing = {}) => {
  const brand = txt(b.brand ?? existing.brand, 30);
  if (!CAM.BRAND_IDS.includes(brand)) throw new Fail(422, 'Choose the make of camera, or "I will paste the RTSP address myself".');
  const host = txt(b.host ?? existing.host, 120);
  if (brand !== 'custom' && !/^[a-z0-9._-]+$/i.test(host)) throw new Fail(422, 'Give the camera’s address on the school network, such as 192.168.1.64.');
  const port = Math.max(1, Math.min(65535, Math.floor(Number(b.port ?? existing.port ?? 554))));
  const channel = Math.max(1, Math.min(64, Math.floor(Number(b.channel ?? existing.channel ?? 1))));
  const customUrl = txt(b.customUrl ?? existing.customUrl, 400);
  if (brand === 'custom' && !/^rtsps?:\/\//i.test(customUrl)) throw new Fail(422, 'Paste the full address, starting with rtsp://');
  // a pasted address carries its own machine and port: read them out of it, so the record still says where it points
  let host2 = host; let port2 = port;
  if (brand === 'custom') {
    const m = /^rtsps?:\/\/(?:[^@/]*@)?([^:/?#]+)(?::(\d+))?/i.exec(customUrl);
    if (!m) throw new Fail(422, 'That address has no machine name or number in it.');
    host2 = m[1].slice(0, 120); port2 = m[2] ? Math.max(1, Math.min(65535, Number(m[2]))) : 554;
  }
  const watch = (Array.isArray(b.watch) ? b.watch : existing.watch || ['fall', 'tamper']).filter((w) => ['fall', 'crowd', 'tamper'].includes(w));
  if (!watch.length) throw new Fail(422, 'Choose at least one thing for the camera to watch for.');
  const sens = Number(b.sensitivity ?? existing.sensitivity ?? 0.6);
  if (!(sens >= 0.1 && sens <= 0.95)) throw new Fail(422, 'The sensitivity must be between 0.1 and 0.95.');
  return {
    name: txt(b.name ?? existing.name, 100), location: txt(b.location ?? existing.location, 120),
    brand, host: host2, port: port2, channel, customUrl, watch, sensitivity: Math.round(sens * 100) / 100,
    stream: ['main', 'sub'].includes(b.stream) ? b.stream : (existing.stream || 'sub'),
    transport: ['tcp', 'udp'].includes(b.transport) ? b.transport : (existing.transport || 'tcp'),
    analog: b.analog === undefined ? !!existing.analog : !!b.analog,
    quietNote: txt(b.quietNote ?? existing.quietNote, 300),
  };
};

exports.add = run('add', async (req, res) => {
  const schoolId = sid(req); const b = req.body || {};
  const p = await SecurityPilot.findOne({ _id: toId(b.pilotId, 'The pilot'), schoolId });
  if (!p) throw new Fail(404, 'Pilot not found.');
  if (p.kind !== 'ai_incident_camera') throw new Fail(422, 'A watched camera belongs to a camera-watching pilot. Write that plan first and have it approved.');
  if (p.status !== 'Active') throw new Fail(409, 'That pilot is not active yet. A camera can only watch under an approved, active plan.');

  const c = clean(b);
  if (c.name.length < 3) throw new Fail(422, 'Name the camera, so an alert says where it is.');
  const classId = b.classId ? toId(b.classId, 'The class') : null;
  if (classId && !(await Class.exists({ _id: classId, schoolId }))) throw new Fail(404, 'Class not found.');

  const m = mintKey();
  const d = await DeviceIntegration.create({
    schoolId, name: c.name, kind: 'camera', location: c.location, pilotId: p._id,
    keyHash: m.hash, keyPrefix: m.prefix, keyExpiresAt: m.expires, createdByName: nameOf(req),
  });
  const cam = await Camera.create({ ...c, schoolId, pilotId: p._id, deviceId: d._id, classId, createdByName: nameOf(req) });
  await K.note(req, 'camera.add', 'Camera', cam._id, { brand: cam.brand, analog: cam.analog });
  res.status(201).json({
    camera: view(cam), key: { secret: m.key, shownOnce: true, expiresAt: m.expires },
    note: 'Copy the key now — it is not shown again. The camera password is never sent to us: you type it into the bridge file on your own machine.',
  });
});

exports.update = run('update', async (req, res) => {
  const schoolId = sid(req);
  const cam = await Camera.findOne({ _id: toId(req.params.id, 'The camera'), schoolId });
  if (!cam) throw new Fail(404, 'Camera not found.');
  if (cam.status === 'Retired') throw new Fail(409, 'This camera is retired.');
  const c = clean(req.body || {}, cam.toObject ? cam.toObject() : cam);
  if (c.name.length < 3) throw new Fail(422, 'Name the camera.');
  if (req.body?.classId !== undefined) {
    const classId = req.body.classId ? toId(req.body.classId, 'The class') : null;
    if (classId && !(await Class.exists({ _id: classId, schoolId }))) throw new Fail(404, 'Class not found.');
    cam.classId = classId;
  }
  Object.assign(cam, c);
  await cam.save();
  await DeviceIntegration.updateOne({ _id: cam.deviceId }, { $set: { name: cam.name, location: cam.location } });
  await K.note(req, 'camera.update', 'Camera', cam._id, {});
  res.json({ camera: view(cam) });
});

exports.setStatus = run('setStatus', async (req, res) => {
  const schoolId = sid(req);
  const cam = await Camera.findOne({ _id: toId(req.params.id, 'The camera'), schoolId });
  if (!cam) throw new Fail(404, 'Camera not found.');
  const want = { pause: 'Paused', resume: 'Active', retire: 'Retired' }[String(req.params.action)];
  if (!want) throw new Fail(422, 'Choose pause, resume or retire.');
  cam.status = want; await cam.save();
  if (want === 'Retired') await DeviceIntegration.updateOne({ _id: cam.deviceId }, { $set: { status: 'Retired' } });
  else await DeviceIntegration.updateOne({ _id: cam.deviceId }, { $set: { status: want === 'Paused' ? 'Disabled' : 'Active' } });
  await K.note(req, `camera.${req.params.action}`, 'Camera', cam._id, {});
  res.json({ camera: view(cam) });
});

exports.rotate = run('rotate', async (req, res) => {
  const schoolId = sid(req);
  const cam = await Camera.findOne({ _id: toId(req.params.id, 'The camera'), schoolId });
  if (!cam) throw new Fail(404, 'Camera not found.');
  const m = mintKey();
  await DeviceIntegration.updateOne({ _id: cam.deviceId }, { $set: { keyHash: m.hash, keyPrefix: m.prefix, keyExpiresAt: m.expires, rotatedAt: new Date() } });
  await K.note(req, 'camera.rotate', 'Camera', cam._id, {});
  res.json({ key: { secret: m.key, shownOnce: true, expiresAt: m.expires }, note: 'The old key stopped working at once. Put the new one in the bridge file and restart the bridge.' });
});

/* ───────────────────────── the file the school's own machine runs on ───────────────────────── */

exports.config = run('config', async (req, res) => {
  const schoolId = sid(req);
  const cams = await Camera.find({ schoolId, status: 'Active' });
  if (!cams.length) throw new Fail(422, 'No camera is active yet.');
  const school = await School.findOne({ _id: schoolId }).select('name');
  const base = txt(req.query.base, 200) || `${req.protocol}://${req.get('host')}`;
  res.json({
    config: {
      school: school?.name || '',
      postTo: `${base.replace(/\/+$/, '')}/api/device-events`,
      heartbeatSeconds: 60,
      keepClipsForDays: 14,
      clipFolder: './clips',
      note: 'Put each camera’s key and password in here on this machine only. Nothing in this file is sent anywhere except the events the bridge chooses to report.',
      cameras: cams.map((c) => ({
        name: c.name,
        location: c.location,
        deviceId: String(c.deviceId),
        deviceKey: 'PASTE_THE_KEY_SHOWN_WHEN_YOU_ADDED_THIS_CAMERA',
        url: CAM.urlFor({ brand: c.brand, host: c.host, port: c.port, channel: c.channel, stream: c.stream, custom: c.customUrl }),
        brand: c.brand,
        onvif: c.brand === 'onvif' ? { host: c.host, port: 80 } : null,
        transport: c.transport,
        watch: c.watch,
        sensitivity: c.sensitivity,
        username: 'PASTE_THE_CAMERA_USERNAME',
        password: 'PASTE_THE_CAMERA_PASSWORD',
      })),
    },
    howTo: [
      'Run this on a machine inside the school, on the same network as the cameras. A cheap mini-PC is enough; the recorder itself often is not.',
      'Install Node 18 or newer and ffmpeg on that machine.',
      'Save this file as bridge.config.json next to the bridge, then fill in each camera’s key, username and password.',
      'Start it with: node bridge/index.js --config bridge.config.json',
      'Clips stay in the clips folder on that machine. Aulensia never receives a picture, a clip or a name.',
    ],
    cannot: CAM.CANNOT,
  });
});

/* ───────────────────────── what the cameras have reported ───────────────────────── */

exports.alerts = run('alerts', async (req, res) => {
  const schoolId = sid(req);
  const q = { schoolId, kind: { $in: ['fall', 'crowd', 'tamper'] } };
  if (['info', 'held', 'used', 'dismissed'].includes(req.query.state)) q.state = req.query.state;
  const es = await DeviceEvent.find(q).sort({ at: -1 }).limit(200);
  const cams = new Map((await Camera.find({ schoolId }).select('name location deviceId')).map((c) => [String(c.deviceId), c]));
  res.json({
    alerts: es.map((e) => {
      const c = cams.get(String(e.deviceId));
      return {
        id: e._id, kind: e.kind, at: e.at, state: e.state, confidence: e.confidence,
        cameraName: c?.name || '', location: c?.location || '',
        zone: e.meta?.zone || '', note: e.meta?.note || '', localRef: e.meta?.localRef || '',
        severity: e.meta?.severity || '', flags: e.flags || [],
        decidedByName: e.decidedByName || '', decidedAt: e.decidedAt || null,
      };
    }),
    note: 'The clip stays on the school’s own machine. What is shown here is the name it was saved under there.',
  });
});

exports.decide = run('decide', async (req, res) => {
  const schoolId = sid(req);
  const e = await DeviceEvent.findOne({ _id: toId(req.params.id, 'The alert'), schoolId });
  if (!e) throw new Fail(404, 'Alert not found.');
  if (!['fall', 'crowd', 'tamper'].includes(e.kind)) throw new Fail(422, 'That is not a camera alert.');
  if (e.state !== 'held') throw new Fail(409, 'Somebody has already closed this alert.');
  const decision = String(req.body?.decision || '');
  if (!['real', 'nothing'].includes(decision)) throw new Fail(422, 'Say whether something really happened, or whether it was nothing.');
  const note = txt(req.body?.note, 300);
  if (note.length < 5) throw new Fail(422, 'Write what you found when you looked.');
  const r = await DeviceEvent.updateOne({ _id: e._id, state: 'held' }, { $set: { state: decision === 'real' ? 'used' : 'dismissed', decidedByName: nameOf(req), decidedAt: new Date(), 'meta.reviewNote': note } });
  if (!r.matchedCount) throw new Fail(409, 'Somebody else closed this alert first.');
  await K.note(req, `camera.alert.${decision}`, 'DeviceEvent', e._id, { kind: e.kind });
  res.json({ ok: true, state: decision === 'real' ? 'used' : 'dismissed', note: decision === 'real' ? 'Recorded. Open an incident if evidence needs keeping.' : 'Closed as nothing.' });
});
