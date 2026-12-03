// Deciding, on the school's own machine, whether something on a camera is worth telling a person about.
//
// This works on tiny grayscale frames (160x120 by default) that ffmpeg hands over, so it costs almost nothing and
// runs on a cheap mini-PC with no graphics card, no model download and no subscription. It is deliberately simple:
//
//   a fall      a sizeable moving region drops quickly down the frame, then stops and stays still
//   a crowd     far more of the frame is moving than is normal for this camera at this time of day
//   tamper      the whole picture changes at once, or the picture goes dark or flat
//
// It will sometimes be wrong. A dropped bag looks a little like a fall, and a PE lesson looks like a crowd. That is
// precisely why nothing here decides anything: every report is held for a person, who sees the clip on this same
// machine and closes the alert. Treat the numbers below as a prompt for a human being, never as a verdict.
//
// A school that wants better accuracy can plug in a pose model (see the README). Nothing about that changes the rule
// that a person decides, and no frame ever leaves this machine either way.

const DEFAULTS = {
  width: 160,
  height: 120,
  fps: 4,
  diffThreshold: 24,        // how different a pixel must be to count as having moved
  blobMinFraction: 0.012,   // a moving region smaller than this much of the frame is ignored (a bird, a shadow)
  fallDropFraction: 0.18,   // how far down the frame the region must travel
  fallWindowMs: 1600,       // within this long
  stillnessMs: 2500,        // and then stay put for this long
  stillnessTolerance: 0.004,
  crowdFraction: 0.14,      // this much of the frame moving, averaged over the window below
  crowdSustainMs: 4000,     // for this long
  tamperFraction: 0.72,     // nearly the whole frame changing at once
  darkMean: 18,             // a lens covered or a light switched off
  flatVariance: 12,         // a lens sprayed or fogged: almost no detail left
  cooldownMs: 45000,        // do not report the same thing over and over
};

const mean = (buf) => { let n = 0; for (let i = 0; i < buf.length; i += 1) n += buf[i]; return n / buf.length; };
const variance = (buf, m) => { let n = 0; for (let i = 0; i < buf.length; i += 1) { const d = buf[i] - m; n += d * d; } return n / buf.length; };

// Where the movement is, and how much of it there is.
function movement(prev, cur, cfg) {
  const { width, height, diffThreshold } = cfg;
  let moved = 0; let sumY = 0; let sumX = 0;
  let minY = height; let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = row + x;
      if (Math.abs(cur[i] - prev[i]) >= diffThreshold) {
        moved += 1; sumY += y; sumX += x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const total = width * height;
  if (!moved) return { fraction: 0, centreY: null, centreX: null, minY: null, maxY: null };
  return {
    fraction: moved / total,
    centreY: sumY / moved,
    centreX: sumX / moved,
    minY,
    maxY,
  };
}

// One camera's running state. Keeping it in here, rather than in the main loop, makes it testable without ffmpeg.
class Watcher {
  constructor(options = {}) {
    this.cfg = { ...DEFAULTS, ...options };
    this.watch = new Set(options.watch || ['fall', 'tamper']);
    this.sensitivity = Number(options.sensitivity) || 0.6;
    this.prev = null;
    this.track = [];           // recent { at, centreY, fraction }
    this.recent = [];          // recent movement, for the crowd average
    this.stillSince = null;
    this.fallCandidate = null; // a drop we have seen, waiting to see whether it stays still
    this.lastReport = {};      // kind -> time, for the cooldown
    this.baseline = null;      // the ordinary amount of movement for this camera
  }

  cooling(kind, at) {
    const last = this.lastReport[kind];
    return last && at - last < this.cfg.cooldownMs;
  }

  // Returns the events worth reporting for this frame. Usually an empty array.
  push(frame, at = Date.now()) {
    const cfg = this.cfg;
    const out = [];
    const m = mean(frame);

    // tamper first: if the lens is covered there is nothing else worth saying
    if (this.watch.has('tamper') && !this.cooling('tamper', at)) {
      if (m <= cfg.darkMean) {
        this.lastReport.tamper = at;
        out.push({ kind: 'tamper', confidence: 0.9, note: 'The picture went dark. The camera may be covered, or its light switched off.' });
      } else if (variance(frame, m) <= cfg.flatVariance) {
        this.lastReport.tamper = at;
        out.push({ kind: 'tamper', confidence: 0.75, note: 'The picture lost almost all detail. The lens may be blocked or sprayed.' });
      }
    }

    if (!this.prev) { this.prev = Buffer.from(frame); return out; }
    const mv = movement(this.prev, frame, cfg);
    this.prev = Buffer.from(frame);

    if (this.watch.has('tamper') && mv.fraction >= cfg.tamperFraction && !this.cooling('tamper', at)) {
      this.lastReport.tamper = at;
      out.push({ kind: 'tamper', confidence: 0.8, note: 'The whole picture changed at once. The camera may have been moved.' });
      this.track = []; this.fallCandidate = null; this.recent = [];
      return out;
    }

    // what counts as a lot of movement here, learned slowly from this camera's own normal
    this.baseline = this.baseline === null ? mv.fraction : this.baseline * 0.995 + mv.fraction * 0.005;

    /* ── a crowd ──
       Movement from one frame to the next comes in bursts: a corridor at break is not uniformly busy, it surges.
       So this averages over the whole window rather than demanding every single frame be above the line, and it
       compares that average against what is normal for this camera. The claim it makes is deliberately modest:
       much more going on here than usual, for several seconds. */
    if (this.watch.has('crowd')) {
      this.recent.push({ at, fraction: mv.fraction });
      while (this.recent.length && at - this.recent[0].at > cfg.crowdSustainMs) this.recent.shift();
      const span = this.recent.length > 1 ? at - this.recent[0].at : 0;
      if (span >= cfg.crowdSustainMs * 0.8 && !this.cooling('crowd', at)) {
        const avg = this.recent.reduce((n, r) => n + r.fraction, 0) / this.recent.length;
        const busy = Math.max(cfg.crowdFraction, (this.baseline || 0) * 3);
        if (avg >= busy) {
          this.lastReport.crowd = at;
          this.recent = [];
          out.push({
            kind: 'crowd',
            confidence: Math.round(Math.min(0.88, 0.45 + (avg - busy) * 2) * 100) / 100,
            note: `Much more movement than usual here, for ${Math.round(cfg.crowdSustainMs / 1000)} seconds or more.`,
          });
        }
      }
    }

    /* ── a fall ── */
    // Note the stillness check below runs even when nothing is moving at all — which is exactly the case that
    // matters, since a person who has fallen produces no movement whatsoever.
    if (this.watch.has('fall')) {
      if (mv.centreY !== null) this.track.push({ at, centreY: mv.centreY, fraction: mv.fraction });
      while (this.track.length && at - this.track[0].at > cfg.fallWindowMs) this.track.shift();

      if (!this.fallCandidate && mv.centreY !== null && mv.fraction >= cfg.blobMinFraction && this.track.length >= 3) {
        const first = this.track[0];
        const drop = (mv.centreY - first.centreY) / cfg.height;
        const span = at - first.at;
        if (drop >= cfg.fallDropFraction && span > 0 && span <= cfg.fallWindowMs) {
          // something sizeable moved sharply downward. Now wait: a person who has fallen stays down.
          this.fallCandidate = { at, drop, speed: drop / (span / 1000), low: mv.centreY / cfg.height };
          this.stillSince = null;
        }
      }

      if (this.fallCandidate) {
        if (mv.fraction <= cfg.stillnessTolerance) {
          this.stillSince = this.stillSince || at;
          if (at - this.stillSince >= cfg.stillnessMs && !this.cooling('fall', at)) {
            const c = this.fallCandidate;
            // more confident the further and faster it dropped, and the lower in the frame it ended
            let conf = 0.42 + Math.min(0.26, (c.drop - cfg.fallDropFraction) * 0.9) + Math.min(0.16, c.speed * 0.08) + Math.min(0.12, Math.max(0, c.low - 0.5) * 0.3);
            conf = Math.round(Math.max(0.2, Math.min(0.93, conf)) * 100) / 100;
            this.lastReport.fall = at;
            this.fallCandidate = null; this.stillSince = null; this.track = [];
            out.push({
              kind: 'fall',
              confidence: conf,
              severity: conf >= 0.75 ? 'high' : conf >= 0.55 ? 'medium' : 'low',
              note: `Something dropped quickly and has not moved for ${Math.round(cfg.stillnessMs / 1000)} seconds.`,
            });
          }
        } else {
          this.stillSince = null;
          // it got up, or it was never a person: forget it after the window passes
          if (at - this.fallCandidate.at > cfg.fallWindowMs + cfg.stillnessMs) this.fallCandidate = null;
        }
      }
    }

    // the school's own sensitivity setting decides what is worth a person's attention at all
    return out.filter((e) => e.kind === 'tamper' || e.confidence >= this.sensitivity * 0.6);
  }
}

module.exports = { Watcher, DEFAULTS, movement, mean, variance };
