// Cameras the school already owns, watched by a program on the school's own machine (E34 + the AI roadmap).
//
// The two rules that matter: a camera only ever watches under an approved, active plan, and no picture, clip, face or
// name can get in even if a device tries to send one. The alert always waits for a person.

module.exports = async ({ call, expect, log, base }) => {
  const mg = require('../lib/pgdoc');
  const School = require('../models/School'); const User = require('../models/User'); const Teacher = require('../models/Teacher');
  const Class = require('../models/Class'); const PermissionGrant = require('../models/PermissionGrant');
  const DeviceEvent = require('../models/DeviceEvent'); const Camera = require('../models/Camera');
  const { generateAccessToken } = require('../utils/jwt'); const { hashPassword } = require('../utils/password');
  console.log('\n— Cameras watched on the school’s own machine —');

  const pw = await hashPassword('Cam@123456');
  const day = (n = 0) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const code = `CAM${Date.now().toString().slice(-4)}`;
  const s = await School.create({ name: `${code} School`, code, email: `${code.toLowerCase()}@cam.test`, phone: '+92-300-7777777', principalName: 'P', adminId: new mg.Types.ObjectId(), isActive: true, studentLimit: 0, timezone: 'UTC' });
  const a1 = await User.create({ schoolId: s._id, name: 'Cam Head', email: `head@${code.toLowerCase()}.test`, password: pw, role: 'admin', isActive: true });
  const a2 = await User.create({ schoolId: s._id, name: 'Cam Dean', email: `dean@${code.toLowerCase()}.test`, password: pw, role: 'admin', isActive: true });
  const a3 = await User.create({ schoolId: s._id, name: 'Cam Bursar', email: `bursar@${code.toLowerCase()}.test`, password: pw, role: 'admin', isActive: true });
  const t1 = await Teacher.create({ schoolId: s._id, schoolCode: code, schoolName: `${code} School`, name: 'Cam Teacher', email: `teacher@${code.toLowerCase()}.test`, password: pw, isActive: true });
  await require('../utils/campus').ensureDefault(s._id);
  const c7 = await Class.create({ schoolId: s._id, standard: '7', division: 'A', academicYear: '2026', classTeacherId: t1._id });
  const A1 = generateAccessToken(String(a1._id), String(s._id), 'admin');
  const A2 = generateAccessToken(String(a2._id), String(s._id), 'admin');
  const A3 = generateAccessToken(String(a3._id), String(s._id), 'admin');
  const T1 = generateAccessToken(String(t1._id), String(s._id), 'teacher');

  const G = (p, t) => call('GET', `/security${p}`, t);
  const PO = (p, b, t) => call('POST', `/security${p}`, t, b || {});
  const PU = (p, b, t) => call('PUT', `/security${p}`, t, b || {});
  const dev = (id, key, body) => call('POST', '/device-events', null, body, { 'X-Device-Id': String(id), 'X-Device-Key': key });

  /* ── 1. the catalogue of what a school can connect ── */
  const cat = (await expect('the makes of camera are listed', G('/cameras/brands', A1))).data;
  log(cat.brands.length >= 10, `with ${cat.brands.length} makes`);
  log(cat.brands.some((b) => b.id === 'hikvision') && cat.brands.some((b) => b.id === 'dahua'), 'including the two commonest');
  log(cat.brands.some((b) => b.id === 'onvif'), 'and ONVIF for anything else recent');
  log(cat.brands.some((b) => b.id === 'custom' && !b.hasTemplate), 'and a way to paste an address by hand');
  log(Array.isArray(cat.cannot) && cat.cannot.length >= 3, 'and it says plainly which cameras cannot work');
  log(cat.cannot.some((x) => /analog/i.test(x) && /recorder|DVR/i.test(x)), 'including an analog camera with no recorder');
  log(cat.watches.some((w) => w.id === 'fall') && cat.watches.some((w) => w.id === 'crowd'), 'and what it can watch for');
  log(!JSON.stringify(cat).match(/face|recognis|recogniz/i), 'and nothing about recognising faces');

  /* ── 2. a camera needs an approved plan first ── */
  const plan = (over = {}) => ({
    title: 'Corridor camera watch', kind: 'ai_incident_camera',
    purpose: 'See whether a program watching the corridor camera notices a fall sooner than a passing adult would.',
    legalBasis: 'Legitimate interest in keeping children safe, with signage at every door',
    dpiaRef: 'DPIA-2026-11', retentionDays: 30,
    manualAlternative: 'Staff on duty remain the way an accident is noticed; the camera only adds a prompt.',
    reviewOn: day(60), ...over,
  });
  const draft = (await expect('a plan for a watched camera can be written', PO('/pilots', plan(), A1), [201])).data.pilot;
  log(draft.status === 'Draft' && /no identity and no picture/i.test(draft.kindLabel || ''), 'its own label promises no identity and no picture');

  const early = await expect('a camera cannot be added under a plan nobody approved', PO('/cameras', { pilotId: draft.id, name: 'Corridor camera', brand: 'hikvision', host: '192.168.1.64' }, A1), [409]);
  log(/not active/i.test(early.data.message || ''), 'and it says why');

  await PO(`/pilots/${draft.id}/ask`, {}, A1);
  await PO(`/pilots/${draft.id}/approve`, { role: 'dpo', note: 'Impact assessment seen' }, A2);
  await PO(`/pilots/${draft.id}/approve`, { role: 'security', note: 'Signage up at every door' }, A3);   // a third person: whoever wrote the plan may not approve it
  const live = (await G('/pilots', A1)).data.pilots.find((p) => p.id === draft.id);
  log(live.status === 'Active', 'two different people approve it, and then it is active');

  /* ── 3. adding the cameras a school actually owns ── */
  const made = (await expect('a modern network camera is added', PO('/cameras', {
    pilotId: draft.id, name: 'Corridor camera', location: 'Ground floor corridor', brand: 'hikvision',
    host: '192.168.1.64', channel: 1, stream: 'sub', watch: ['fall', 'tamper'], sensitivity: 0.6, classId: c7._id,
  }, A1), [201])).data;
  log(/^sk_/.test(made.key.secret) && made.key.shownOnce === true, 'with a key of its own, shown once');
  log(/Streaming\/Channels\/102/.test(made.camera.address), 'and the right address for that make and its lighter stream');
  log(/\{PASSWORD\}/.test(made.camera.address), 'with the password left as a blank to fill in on the school’s machine');
  log(/never sent to us/i.test(made.note || ''), 'and it says the password never comes to us');

  const analog = (await expect('an old analog camera is added through its recorder', PO('/cameras', {
    pilotId: draft.id, name: 'Old yard camera', location: 'Back yard', brand: 'dahua',
    host: '192.168.1.108', channel: 5, analog: true, watch: ['fall'], sensitivity: 0.7,
  }, A1), [201])).data.camera;
  log(/channel=5/.test(analog.address), 'addressed as channel 5 on the recorder it is wired into');
  log(analog.analog === true, 'and recorded as an analog camera');

  const pasted = (await expect('an address pasted by hand is accepted', PO('/cameras', {
    pilotId: draft.id, name: 'Odd camera', brand: 'custom', customUrl: 'rtsp://10.1.1.9:554/some/odd/path', watch: ['fall'],
  }, A1), [201])).data.camera;
  log(pasted.address === 'rtsp://10.1.1.9:554/some/odd/path', 'exactly as it was given');
  log(pasted.host === '10.1.1.9' && pasted.port === 554, 'and the machine it points at is read out of it');

  await expect('an unknown make', PO('/cameras', { pilotId: draft.id, name: 'Mystery', brand: 'nosuchbrand', host: '10.0.0.1' }, A1), [422]);
  await expect('a pasted address that is not RTSP', PO('/cameras', { pilotId: draft.id, name: 'Web page', brand: 'custom', customUrl: 'https://example.test/stream' }, A1), [422]);
  await expect('an address that is not an address', PO('/cameras', { pilotId: draft.id, name: 'Bad host', brand: 'hikvision', host: 'not a host!' }, A1), [422]);
  await expect('a camera with no name', PO('/cameras', { pilotId: draft.id, name: 'x', brand: 'hikvision', host: '10.0.0.2' }, A1), [422]);
  await expect('a camera watching for nothing', PO('/cameras', { pilotId: draft.id, name: 'Idle camera', brand: 'hikvision', host: '10.0.0.3', watch: [] }, A1), [422]);
  await expect('a sensitivity of zero', PO('/cameras', { pilotId: draft.id, name: 'Jumpy camera', brand: 'hikvision', host: '10.0.0.4', watch: ['fall'], sensitivity: 0 }, A1), [422]);
  await expect('a teacher with no grant cannot add a camera', PO('/cameras', { pilotId: draft.id, name: 'Sneaky', brand: 'hikvision', host: '10.0.0.5' }, T1), [403]);

  const badgePlan = (await PO('/pilots', plan({ title: 'Badge plan', kind: 'badge_attendance', purpose: 'Check whether badge scans give a reliable extra record of arrival at the gate.' }), A1)).data.pilot;
  await expect('a camera cannot hide under a badge pilot', PO('/cameras', { pilotId: badgePlan.id, name: 'Wrong plan', brand: 'hikvision', host: '10.0.0.6' }, A1), [422]);

  /* ── 4. the file the school runs on its own machine ── */
  const cfg = (await expect('the school can download the bridge settings', G('/cameras/config', A1))).data;
  log(cfg.config.cameras.length === 3, 'with every active camera in it');
  log(cfg.config.cameras.every((c) => c.password === 'PASTE_THE_CAMERA_PASSWORD'), 'and no password in it, because we never had one');
  log(cfg.config.cameras.every((c) => c.deviceKey.startsWith('PASTE_')), 'and no key in it either');
  log(cfg.config.cameras.every((c) => /^[0-9a-f]{24}$/.test(c.deviceId)), 'but each camera\u2019s id is there, which the bridge needs to sign in');
  log(/device-events$/.test(cfg.config.postTo), 'it says where to send what it saw');
  log(cfg.howTo.some((h) => /inside the school/i.test(h)), 'and that it must run inside the school');
  log(cfg.howTo.some((h) => /never receives a picture/i.test(h)), 'and that no picture ever reaches us');
  log(Array.isArray(cfg.cannot) && cfg.cannot.length >= 3, 'and which cameras will not work');
  log(!/sk_/.test(JSON.stringify(cfg)), 'no real key is in the downloaded file');

  /* ── 5. what the bridge sends, and what is refused ── */
  const id = made.camera.deviceId; const key = made.key.secret;
  const at = new Date().toISOString();

  const pic = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at, confidence: 0.8, snapshot: 'data:image/jpeg;base64,/9j/4AAQSkZJRg' }] });
  log(pic.status === 201 && pic.data.rejected?.[0]?.reason === 'biometric_data_refused', 'a camera trying to send a picture is refused');
  const faced = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at, confidence: 0.8, faceEmbedding: [0.1, 0.2, 0.3] }] });
  log(faced.data.rejected?.[0]?.reason === 'biometric_data_refused', 'and so is anything that looks like a face');
  const named = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at, confidence: 0.8, studentName: 'Some Child' }] });
  log(named.data.accepted + named.data.held === 1 && named.data.ignoredFields >= 1, 'a name sent alongside is simply dropped, and the rest is kept');

  const noConf = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at: new Date(Date.now() - 1000).toISOString() }] });
  log(noConf.data.rejected?.[0]?.reason === 'bad_confidence', 'a fall with no idea how sure it is gets refused');

  const good = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at: new Date(Date.now() - 2000).toISOString(), confidence: 0.82, zone: 'corridor', severity: 'high', localRef: 'corridor/2026-12-03T10-02-11.mp4', note: 'Person on the floor for 6 seconds' }] });
  log(good.status === 201 && good.data.held === 1 && good.data.accepted === 0, 'a real report is held for a person, never acted on by itself');

  const crowd = await dev(id, key, { deviceTime: at, events: [{ kind: 'crowd', at: new Date(Date.now() - 3000).toISOString(), confidence: 0.4, zone: 'stairs' }] });
  log(crowd.data.held === 1, 'an unusual crowd is held too');
  await expect('a camera cannot report a badge scan', dev(id, key, { deviceTime: at, events: [{ kind: 'badge_scan', at, badgeId: 'X' }] }), [201])
    .then((r) => log(r.data.rejected?.[0]?.reason === 'kind_not_allowed', 'and it cannot report a kind its plan does not allow'));

  /* ── 6. a person decides ── */
  const alerts = (await expect('the alerts are listed', G('/camera-alerts', A1))).data;
  log(alerts.alerts.length >= 3, `with ${alerts.alerts.length} of them`);
  log(alerts.alerts.every((x) => x.cameraName === 'Corridor camera'), 'each one says which camera it came from');
  const fall = alerts.alerts.find((x) => x.kind === 'fall' && x.state === 'held' && x.localRef);
  log(!!fall && fall.location === 'Ground floor corridor', 'and where that camera is');
  log(fall.localRef === 'corridor/2026-12-03T10-02-11.mp4', 'and the name of the clip on the school’s own machine');
  log(/own machine/i.test(alerts.note || ''), 'and the screen says the clip never left the school');
  const flat = JSON.stringify(alerts);
  log(!/studentName|admissionNumber|"studentId":"[0-9a-f]{24}"/.test(flat), 'no child is named anywhere in it');

  const low = alerts.alerts.find((x) => x.kind === 'crowd');
  log((low.flags || []).includes('low-confidence'), 'one it was unsure about is marked as unsure');

  await expect('closing an alert needs a decision', PO(`/camera-alerts/${fall.id}/decide`, { note: 'I looked' }, A1), [422]);
  await expect('and needs what was found', PO(`/camera-alerts/${fall.id}/decide`, { decision: 'real' }, A1), [422]);
  const closed = await expect('a person closes it', PO(`/camera-alerts/${fall.id}/decide`, { decision: 'real', note: 'A child slipped. The nurse saw her and she is fine.' }, A1));
  log(closed.data.state === 'used', 'and it is recorded as something that really happened');
  await expect('it cannot be closed twice', PO(`/camera-alerts/${fall.id}/decide`, { decision: 'nothing', note: 'Changed my mind' }, A1), [409]);

  const after = (await G('/camera-alerts?state=used', A1)).data.alerts.find((x) => x.id === fall.id);
  log(!!after && after.decidedByName === 'Cam Head', 'and it says who looked');

  const nothing = (await G('/camera-alerts', A1)).data.alerts.find((x) => x.kind === 'crowd' && x.state === 'held');
  await expect('one that turned out to be nothing', PO(`/camera-alerts/${nothing.id}/decide`, { decision: 'nothing', note: 'Normal break-time queue at the stairs.' }, A1));

  /* ── 7. pausing, retiring, new keys ── */
  await expect('a camera can be paused', PO(`/cameras/${made.camera.id}/pause`, {}, A1));
  const paused = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at: new Date(Date.now() - 4000).toISOString(), confidence: 0.9 }] });
  log(paused.status === 401 || paused.status === 403, 'and a paused camera is no longer listened to');
  await expect('and resumed', PO(`/cameras/${made.camera.id}/resume`, {}, A1));

  const rot = (await expect('its key can be replaced', PO(`/cameras/${made.camera.id}/rotate-key`, {}, A1))).data;
  log(/^sk_/.test(rot.key.secret) && rot.key.secret !== key, 'with a new one');
  const oldKey = await dev(id, key, { deviceTime: at, events: [{ kind: 'fall', at, confidence: 0.9 }] });
  log(oldKey.status === 401, 'and the old key stops working at once');

  await expect('a camera can be changed', PU(`/cameras/${made.camera.id}`, { sensitivity: 0.8, watch: ['fall', 'crowd', 'tamper'] }, A1));
  const upd = (await G('/cameras', A1)).data.cameras.find((c) => c.id === made.camera.id);
  log(upd.sensitivity === 0.8 && upd.watch.length === 3, 'and it remembers the change');

  await expect('and retired', PO(`/cameras/${pasted.id}/retire`, {}, A1));
  await expect('a retired camera cannot be changed', PU(`/cameras/${pasted.id}`, { sensitivity: 0.5 }, A1), [409]);

  /* ── 8. nobody else may look ── */
  await expect('a teacher with no grant cannot see the cameras', G('/cameras', T1), [403]);
  await expect('nor the alerts', G('/camera-alerts', T1), [403]);
  await expect('nor download the bridge settings', G('/cameras/config', T1), [403]);
  await expect('and nobody signed out can', G('/cameras', null), [401]);

  /* ── 9. the password really is not stored ── */
  const raw = await Camera.find({ schoolId: s._id });
  const dump = JSON.stringify(raw);
  log(!/password|passwd|"pass"/i.test(dump), 'no camera password is anywhere in the database');
  const evs = await DeviceEvent.find({ schoolId: s._id, kind: { $in: ['fall', 'crowd'] } });
  const evDump = JSON.stringify(evs);
  log(!/data:image|base64/i.test(evDump), 'and no picture is anywhere in the events');
  log(evs.every((e) => !e.studentId), 'and not one alert is tied to a child');
};
