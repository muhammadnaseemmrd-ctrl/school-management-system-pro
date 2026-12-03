// Running a spell in which a director uses somebody else's account: holding what they change, and putting it
// through for real once the account's owner agrees.
//
// Approving replays the request exactly as it arrived, as the account's owner, through the ordinary route. That
// matters: the change then passes every check the school's own rules impose — permissions, maker-checker, scope —
// instead of being written straight to the database by a shortcut that trusts itself.

const ActingSession = require('../../models/ActingSession');
const PendingChange = require('../../models/PendingChange');
const { generateAccessToken } = require('../jwt');
const G = require('./guard');

const MAX_BODY = 200 * 1024;   // a held change keeps its request; anything larger is not a form submission

// Whether the session is still open. A closed or missing session means the token is spent.
const liveSession = async (id) => {
  if (!id) return null;
  const s = await ActingSession.findById(id);
  if (!s || s.endedAt) return null;
  return s;
};

// Called from authenticate for every request carrying an acting token. Returns { handled } — when true the reply
// has already been sent and the request must go no further.
const applyRules = async (req, res) => {
  const acting = req.user.actingAs || {};
  const session = await liveSession(acting.sessionId);
  if (!session) {
    res.status(401).json({
      message: 'That spell of using this account has ended. Sign in as the user again if you still need to.',
      code: 'ACTING_ENDED',
    });
    return { handled: true };
  }

  const verdict = G.classify(req);

  if (verdict.action === 'pass') {
    if (req.method === 'GET') ActingSession.updateOne({ _id: session._id }, { $inc: { reads: 1 } }).catch(() => {});
    return { handled: false };
  }

  if (verdict.action === 'blocked') {
    await ActingSession.updateOne({ _id: session._id }, { $inc: { blockedReads: 1 } }).catch(() => {});
    res.status(403).json({
      message: `This stays closed while you are using somebody else's account: ${verdict.what}. The person whose account this is can see it; you cannot.`,
      code: 'CLOSED_WHILE_ACTING',
    });
    return { handled: true };
  }

  if (verdict.action === 'refused') {
    res.status(403).json({
      message: `You cannot ${verdict.what} while using somebody else's account, even with their approval afterwards.`,
      code: 'NOT_WHILE_ACTING',
    });
    return { handled: true };
  }

  // hold: keep the request, change nothing
  const size = Buffer.byteLength(JSON.stringify(req.body || {}));
  if (size > MAX_BODY) {
    res.status(413).json({ message: 'That is too large to hold for approval. Ask the person to do it themselves.', code: 'TOO_BIG_TO_HOLD' });
    return { handled: true };
  }

  const held = await PendingChange.create({
    schoolId: session.schoolId,
    sessionId: session._id,
    organizationId: session.organizationId,
    directorId: session.directorId,
    directorName: session.directorName,
    userId: session.userId,
    userRole: session.userRole,
    method: req.method,
    path: verdict.path,
    body: req.body || {},
    summary: verdict.summary,
    area: verdict.area,
    state: 'waiting',
  });
  await ActingSession.updateOne({ _id: session._id }, { $inc: { changes: 1 } }).catch(() => {});

  res.status(202).json({
    message: `Saved for ${session.userName || 'the account’s owner'} to approve. Nothing has changed yet.`,
    code: 'HELD_FOR_APPROVAL',
    held: { id: held._id, summary: held.summary, area: held.area },
  });
  return { handled: true };
};

/* ───────────────────────── putting an approved change through ───────────────────────── */

// The replay goes back through the school's own API as the account's owner, so every ordinary rule still applies.
// Doing it over the loopback rather than reaching into the database keeps one path for writing, not two.
const replay = async (change, baseUrl) => {
  const token = generateAccessToken(String(change.userId), String(change.schoolId), change.userRole);
  const url = `${String(baseUrl).replace(/\/+$/, '')}/api${change.path.startsWith('/') ? '' : '/'}${change.path}`;
  const started = Date.now();
  try {
    const r = await fetch(url, {
      method: change.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Replayed-From': String(change._id),
      },
      body: ['GET', 'HEAD'].includes(change.method) ? undefined : JSON.stringify(change.body || {}),
      signal: AbortSignal.timeout(25000),
    });
    let payload = null;
    try { payload = await r.json(); } catch (e) { payload = null; }
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      message: String(payload?.message || (r.ok ? 'Done.' : `The school refused it (${r.status}).`)).slice(0, 500),
      ms: Date.now() - started,
    };
  } catch (e) {
    return { ok: false, status: 0, message: `It could not be put through: ${e.message}`.slice(0, 500), ms: Date.now() - started };
  }
};

// Where to send the replay. The request that approves a change is itself arriving at the school's own address,
// which is the one address we can be sure answers.
const baseFrom = (req) => {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL;
  // Behind Vercel's proxy req.protocol reads http unless the app trusts the proxy, and calling our own https host
  // over http would bounce. The forwarded header is what the edge actually received.
  const fwd = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const scheme = fwd || req.protocol || 'https';
  return `${scheme}://${req.get('host')}`;
};

module.exports = { applyRules, replay, baseFrom, liveSession };
