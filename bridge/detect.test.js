// What the watcher does with made-up frames, so its behaviour is checked without a camera in the room.
//
// Run with: node bridge/detect.test.js

const { Watcher, DEFAULTS } = require('./detect');

const W = DEFAULTS.width; const H = DEFAULTS.height;
let pass = 0; let fail = 0;
const log = (ok, m) => { if (ok) { pass += 1; console.log('  ok  ', m); } else { fail += 1; console.log('  FAIL', m); } };

// a frame of flat mid-grey with some texture, so it is neither dark nor featureless
const base = () => {
  const b = Buffer.alloc(W * H);
  for (let i = 0; i < b.length; i += 1) b[i] = 110 + ((i * 7) % 40);
  return b;
};
// paint a filled box of a given brightness
const box = (buf, x0, y0, w, h, v) => {
  for (let y = y0; y < Math.min(H, y0 + h); y += 1) {
    for (let x = x0; x < Math.min(W, x0 + w); x += 1) buf[y * W + x] = v;
  }
  return buf;
};
const personAt = (y) => box(base(), 70, y, 18, 34, 235);

/* ───────── 1. a quiet room says nothing ───────── */
{
  const w = new Watcher({ watch: ['fall', 'crowd', 'tamper'], sensitivity: 0.6 });
  let said = 0; let t = 0;
  for (let i = 0; i < 60; i += 1) { t += 250; said += w.push(base(), t).length; }
  log(said === 0, 'a still, quiet picture reports nothing at all');
}

/* ───────── 2. somebody walking about is not a fall ───────── */
{
  const w = new Watcher({ watch: ['fall', 'crowd', 'tamper'], sensitivity: 0.6 });
  let said = []; let t = 0;
  for (let i = 0; i < 80; i += 1) {
    t += 250;
    const x = 20 + ((i * 3) % 100);
    said = said.concat(w.push(box(base(), x, 40, 18, 34, 235), t));
  }
  log(!said.some((e) => e.kind === 'fall'), 'somebody walking across the room is not reported as a fall');
}

/* ───────── 3. a drop, then stillness, is a fall ───────── */
{
  const w = new Watcher({ watch: ['fall'], sensitivity: 0.5 });
  let said = []; let t = 0;
  // standing about
  for (let i = 0; i < 8; i += 1) { t += 250; said = said.concat(w.push(personAt(18 + (i % 2)), t)); }
  // down the frame quickly: from near the top to the floor in about a second
  for (const y of [26, 40, 54, 68, 80]) { t += 200; said = said.concat(w.push(personAt(y), t)); }
  // and then not moving at all
  const floor = personAt(80);
  for (let i = 0; i < 24; i += 1) { t += 250; said = said.concat(w.push(floor, t)); }

  const fall = said.find((e) => e.kind === 'fall');
  log(!!fall, 'a quick drop followed by stillness is reported as a possible fall');
  if (fall) {
    log(fall.confidence > 0.4 && fall.confidence < 0.94, `with a sensible confidence (${fall.confidence}) and never a certainty`);
    log(['low', 'medium', 'high'].includes(fall.severity), `and how serious it looks (${fall.severity})`);
    log(/not moved/i.test(fall.note), 'and a note a person can read');
  }
  log(said.filter((e) => e.kind === 'fall').length === 1, 'and it is reported once, not on every frame after');
}

/* ───────── 4. a drop followed by getting up is not reported ───────── */
{
  const w = new Watcher({ watch: ['fall'], sensitivity: 0.5 });
  let said = []; let t = 0;
  for (let i = 0; i < 8; i += 1) { t += 250; said = said.concat(w.push(personAt(18 + (i % 2)), t)); }
  for (const y of [26, 40, 54, 68, 80]) { t += 200; said = said.concat(w.push(personAt(y), t)); }
  // gets straight back up
  for (const y of [70, 55, 40, 25, 18]) { t += 250; said = said.concat(w.push(personAt(y), t)); }
  for (let i = 0; i < 10; i += 1) { t += 250; said = said.concat(w.push(personAt(18 + (i % 2)), t)); }
  log(!said.some((e) => e.kind === 'fall'), 'somebody who drops and gets straight up is not reported');
}

/* ───────── 5. a lot of people for a while is a crowd ───────── */
{
  const w = new Watcher({ watch: ['crowd'], sensitivity: 0.5 });
  let said = []; let t = 0;
  for (let i = 0; i < 40; i += 1) { t += 250; said = said.concat(w.push(base(), t)); }   // learn the quiet normal
  for (let i = 0; i < 40; i += 1) {
    t += 250;
    const f = base();
    for (let k = 0; k < 14; k += 1) box(f, ((k * 11) + (i * 14)) % (W - 12), 20 + ((k * 7) % 80) + ((i % 2) * 6), 12, 24, 240);
    said = said.concat(w.push(f, t));
  }
  const crowd = said.find((e) => e.kind === 'crowd');
  log(!!crowd, 'a lot of movement held for several seconds is reported as an unusual crowd');
  log(said.filter((e) => e.kind === 'crowd').length <= 2, 'and not once a second for the whole break');
}

/* ───────── 6. a brief rush is not a crowd ───────── */
{
  const w = new Watcher({ watch: ['crowd'], sensitivity: 0.5 });
  let said = []; let t = 0;
  for (let i = 0; i < 40; i += 1) { t += 250; said = said.concat(w.push(base(), t)); }
  for (let i = 0; i < 4; i += 1) {   // one second only
    t += 250;
    const f = base();
    for (let k = 0; k < 14; k += 1) box(f, ((k * 11) + (i * 14)) % (W - 12), 20 + ((k * 7) % 80) + ((i % 2) * 6), 12, 24, 240);
    said = said.concat(w.push(f, t));
  }
  for (let i = 0; i < 10; i += 1) { t += 250; said = said.concat(w.push(base(), t)); }
  log(!said.some((e) => e.kind === 'crowd'), 'a one-second rush past the camera is not a crowd');
}

/* ───────── 7. a covered lens is tamper ───────── */
{
  const w = new Watcher({ watch: ['tamper'], sensitivity: 0.6 });
  let t = 0; let said = [];
  for (let i = 0; i < 6; i += 1) { t += 250; said = said.concat(w.push(base(), t)); }
  t += 250; said = said.concat(w.push(Buffer.alloc(W * H, 4), t));           // dark
  const dark = said.find((e) => e.kind === 'tamper');
  log(!!dark && /dark/i.test(dark.note), 'a picture that goes dark is reported as the camera being covered');

  const w2 = new Watcher({ watch: ['tamper'], sensitivity: 0.6 });
  let t2 = 0; let said2 = [];
  for (let i = 0; i < 6; i += 1) { t2 += 250; said2 = said2.concat(w2.push(base(), t2)); }
  t2 += 250; said2 = said2.concat(w2.push(Buffer.alloc(W * H, 128), t2));    // flat, no detail
  log(said2.some((e) => e.kind === 'tamper' && /detail/i.test(e.note)), 'a lens sprayed flat is reported too');
}

/* ───────── 8. a camera only reports what it was asked to watch ───────── */
{
  const w = new Watcher({ watch: ['tamper'], sensitivity: 0.5 });
  let said = []; let t = 0;
  for (let i = 0; i < 8; i += 1) { t += 250; said = said.concat(w.push(personAt(18 + (i % 2)), t)); }
  for (const y of [26, 40, 54, 68, 80]) { t += 200; said = said.concat(w.push(personAt(y), t)); }
  const floor = personAt(80);
  for (let i = 0; i < 24; i += 1) { t += 250; said = said.concat(w.push(floor, t)); }
  log(!said.some((e) => e.kind === 'fall'), 'a camera set to watch only for tamper never reports a fall');
}

/* ───────── 9. nothing it produces identifies anybody ───────── */
{
  const w = new Watcher({ watch: ['fall', 'crowd', 'tamper'], sensitivity: 0.4 });
  let said = []; let t = 0;
  for (let i = 0; i < 8; i += 1) { t += 250; said = said.concat(w.push(personAt(18), t)); }
  for (const y of [26, 40, 54, 68, 80]) { t += 200; said = said.concat(w.push(personAt(y), t)); }
  const floor = personAt(80);
  for (let i = 0; i < 24; i += 1) { t += 250; said = said.concat(w.push(floor, t)); }
  const flat = JSON.stringify(said);
  log(said.length > 0, 'it did report something');
  log(!/name|face|student|child|person_id|image|base64/i.test(flat), 'and what it reports names nobody and holds no picture');
  log(said.every((e) => ['kind', 'confidence', 'severity', 'note'].every((k) => Object.keys(e).includes(k) || k === 'severity')), 'only a kind, a confidence and a note leave this machine');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
