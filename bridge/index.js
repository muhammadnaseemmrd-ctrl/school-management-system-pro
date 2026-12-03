// The Aulensia camera bridge: runs on the school's own machine, watches the school's own cameras, and sends up
// one sentence when it thinks something is worth a person's attention.
//
// Why this program exists at all: a school's cameras sit on the school's own network, behind its own router, and
// Aulensia cannot reach them. Nor should it. So the watching happens here, on a machine the school owns and can
// unplug, and the only thing that travels is a short report — a kind, a confidence, a note, and the name of the clip
// this machine saved on its own disk.
//
// What never leaves this machine: the video, a still frame, a face, a name, a number. The server refuses them even
// if a modified bridge tried to send them.
//
// Usage:  node bridge/index.js --config bridge.config.json
//         node bridge/index.js --config bridge.config.json --dry-run     (watch and print, send nothing)
//         node bridge/index.js --check                                    (is ffmpeg here?)

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Watcher, DEFAULTS } = require('./detect');
const onvif = require('./onvif');

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d = null) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const DRY = flag('--dry-run');
const now = () => new Date().toISOString();
const say = (...m) => console.log(new Date().toISOString().slice(11, 19), ...m);

/* ───────────────────────── is this machine ready ───────────────────────── */

function ffmpegVersion() {
  return new Promise((resolve) => {
    const p = spawn('ffmpeg', ['-version']);
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', () => resolve(null));
    p.on('close', () => resolve(out.split('\n')[0] || null));
  });
}

async function check() {
  const v = await ffmpegVersion();
  const node = process.versions.node;
  say(`Node ${node}${Number(node.split('.')[0]) >= 18 ? '' : '  ← too old, Node 18 or newer is needed'}`);
  say(v ? `ffmpeg found: ${v}` : 'ffmpeg NOT found. Install it, then run this again.');
  return !!v && Number(node.split('.')[0]) >= 18;
}

/* ───────────────────────── the settings file ───────────────────────── */

function loadConfig(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const c = raw.config || raw;
  if (!c.postTo) throw new Error('The settings have no postTo address. Download them again from Security devices.');
  if (!Array.isArray(c.cameras) || !c.cameras.length) throw new Error('The settings list no cameras.');
  const left = c.cameras.filter((x) => /^PASTE_/.test(String(x.deviceKey)) || /^PASTE_/.test(String(x.password)));
  if (left.length && !DRY) throw new Error(`Fill in the key, username and password for: ${left.map((x) => x.name).join(', ')}`);
  return c;
}

// The address with the real username and password put in, which happens only here, on this machine.
function addressFor(cam) {
  const url = String(cam.url || '');
  if (!url) return '';
  return url
    .replace('{USER}', encodeURIComponent(cam.username || ''))
    .replace('{PASSWORD}', encodeURIComponent(cam.password || ''));
}

/* ───────────────────────── talking to Aulensia ───────────────────────── */

async function post(cfg, cam, body, pathSuffix = '') {
  if (DRY) { say(`[dry run] would send to ${cam.name}:`, JSON.stringify(body.events || body)); return { ok: true, dry: true }; }
  try {
    const r = await fetch(cfg.postTo + pathSuffix, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': String(cam.deviceId || cam.id || ''), 'X-Device-Key': String(cam.deviceKey) },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    let data = null; try { data = JSON.parse(text); } catch (e) { /* not json */ }
    if (!r.ok) { say(`${cam.name}: the server said ${r.status}`, data?.message || text.slice(0, 200)); return { ok: false, status: r.status }; }
    return { ok: true, data };
  } catch (e) {
    say(`${cam.name}: could not reach Aulensia (${e.message}). It will try again.`);
    return { ok: false, error: e.message };
  }
}

/* ───────────────────────── the clips, which stay here ───────────────────────── */

function startRecorder(cfg, cam, address) {
  const dir = path.resolve(cfg.clipFolder || './clips', cam.name.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase());
  fs.mkdirSync(dir, { recursive: true });
  // a rolling set of short pieces, so when something happens the piece covering it is already on disk
  const p = spawn('ffmpeg', [
    '-nostdin', '-loglevel', 'error',
    '-rtsp_transport', cam.transport === 'udp' ? 'udp' : 'tcp',
    '-i', address,
    '-an', '-c', 'copy',
    '-f', 'segment', '-segment_time', '10', '-reset_timestamps', '1', '-strftime', '1',
    path.join(dir, '%Y-%m-%dT%H-%M-%S.mp4'),
  ]);
  p.stderr.on('data', (d) => { const m = String(d).trim(); if (m) say(`${cam.name} recorder:`, m.slice(0, 180)); });
  return { proc: p, dir };
}

// The newest piece on disk: that is the one covering what just happened.
function latestClip(dir) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4'));
    if (!files.length) return '';
    files.sort();
    return path.join(path.basename(dir), files[files.length - 1]);
  } catch (e) { return ''; }
}

function sweepClips(cfg) {
  const root = path.resolve(cfg.clipFolder || './clips');
  const keepMs = Math.max(1, Number(cfg.keepClipsForDays) || 14) * 86400000;
  let gone = 0;
  const walk = (d) => {
    let entries = []; try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      try { if (Date.now() - fs.statSync(full).mtimeMs > keepMs) { fs.unlinkSync(full); gone += 1; } } catch (err) { /* in use */ }
    }
  };
  walk(root);
  if (gone) say(`Removed ${gone} clip${gone === 1 ? '' : 's'} older than ${cfg.keepClipsForDays || 14} days.`);
}

/* ───────────────────────── watching one camera ───────────────────────── */

async function watchCamera(cfg, cam) {
  let address = addressFor(cam);

  // an ONVIF camera is asked for its own address, which saves looking it up per model
  if (!address && cam.onvif?.host) {
    try {
      address = await onvif.streamUrl({ host: cam.onvif.host, port: cam.onvif.port || 80, user: cam.username, pass: cam.password });
      say(`${cam.name}: the camera gave its own stream address.`);
    } catch (e) {
      say(`${cam.name}: asking the camera for its address did not work (${e.message}). Paste the address into the settings by hand.`);
    }
  }
  if (!address) { say(`${cam.name}: no address, so it is not being watched.`); return null; }

  const w = new Watcher({ watch: cam.watch || ['fall', 'tamper'], sensitivity: cam.sensitivity });
  const width = DEFAULTS.width; const height = DEFAULTS.height; const frameBytes = width * height;
  const rec = startRecorder(cfg, cam, address);
  let buf = Buffer.alloc(0);
  let frames = 0;
  let restarts = 0;
  let ff = null;
  let stopping = false;

  const queue = [];
  const flush = async () => {
    if (!queue.length) return;
    const events = queue.splice(0, 50);
    await post(cfg, cam, { deviceTime: now(), events });
  };

  const report = (e) => {
    const localRef = latestClip(rec.dir);
    queue.push({
      kind: e.kind,
      at: now(),
      confidence: e.confidence,
      ...(e.severity ? { severity: e.severity } : {}),
      ...(cam.location ? { zone: String(cam.location).slice(0, 40) } : {}),
      ...(localRef ? { localRef: localRef.slice(0, 120) } : {}),
      note: String(e.note || '').slice(0, 120),
    });
    say(`${cam.name}: ${e.kind} (${e.confidence})${localRef ? ` — clip kept here as ${localRef}` : ''}`);
    flush();
  };

  const start = () => {
    if (stopping) return;
    // small grey frames: enough to see a shape move, far too little to see a face
    ff = spawn('ffmpeg', [
      '-nostdin', '-loglevel', 'error',
      '-rtsp_transport', cam.transport === 'udp' ? 'udp' : 'tcp',
      '-i', address,
      '-an',
      '-vf', `fps=${DEFAULTS.fps},scale=${width}:${height}`,
      '-pix_fmt', 'gray', '-f', 'rawvideo', '-',
    ]);

    ff.stdout.on('data', (chunk) => {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      while (buf.length >= frameBytes) {
        const frame = buf.subarray(0, frameBytes);
        buf = buf.subarray(frameBytes);
        frames += 1;
        try { for (const e of w.push(frame, Date.now())) report(e); }
        catch (err) { say(`${cam.name}: could not read a frame (${err.message})`); }
      }
      if (buf.length > frameBytes * 8) buf = buf.subarray(buf.length - frameBytes);   // never grow without bound
    });

    ff.stderr.on('data', (d) => { const m = String(d).trim(); if (m) say(`${cam.name}:`, m.slice(0, 180)); });
    ff.on('error', (e) => say(`${cam.name}: ffmpeg would not start (${e.message})`));
    ff.on('close', () => {
      if (stopping) return;
      restarts += 1;
      const wait = Math.min(60000, 2000 * restarts);
      say(`${cam.name}: the stream stopped. Trying again in ${Math.round(wait / 1000)}s.`);
      setTimeout(start, wait);
    });
  };

  start();

  const beat = setInterval(async () => {
    if (!DRY) await post(cfg, cam, { deviceTime: now() }, '/heartbeat');
    say(`${cam.name}: ${frames} frames seen since starting.`);
  }, Math.max(30, Number(cfg.heartbeatSeconds) || 60) * 1000);

  return () => { stopping = true; clearInterval(beat); try { ff?.kill('SIGTERM'); } catch (e) { /* gone */ } try { rec.proc.kill('SIGTERM'); } catch (e) { /* gone */ } };
}

/* ───────────────────────── main ───────────────────────── */

(async () => {
  if (flag('--check')) { process.exit((await check()) ? 0 : 1); }

  const file = opt('--config', 'bridge.config.json');
  if (!fs.existsSync(file)) {
    say(`No settings file at ${file}.`);
    say('Download one from Aulensia: Security devices → Cameras → Get the bridge settings.');
    process.exit(1);
  }
  if (!(await ffmpegVersion())) { say('ffmpeg is not installed on this machine. Install it and run this again.'); process.exit(1); }

  let cfg;
  try { cfg = loadConfig(file); } catch (e) { say(e.message); process.exit(1); }

  say(`Aulensia camera bridge for ${cfg.school || 'this school'}.`);
  say(`${cfg.cameras.length} camera${cfg.cameras.length === 1 ? '' : 's'}. Reports go to ${cfg.postTo}.`);
  say(`Clips stay on this machine in ${path.resolve(cfg.clipFolder || './clips')} for ${cfg.keepClipsForDays || 14} days.`);
  say('No video, still picture, face or name is ever sent anywhere.');
  if (DRY) say('Dry run: nothing will be sent.');

  const stops = (await Promise.all(cfg.cameras.map((cam) => watchCamera(cfg, cam)))).filter(Boolean);
  const sweep = setInterval(() => sweepClips(cfg), 6 * 3600 * 1000);
  sweepClips(cfg);

  const bye = () => { say('Stopping.'); clearInterval(sweep); stops.forEach((f) => f()); setTimeout(() => process.exit(0), 500); };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
})();
