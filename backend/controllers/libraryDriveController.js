// The book library: one Drive the platform owner connects, which every school can then read.
//
// The owner sets it up; school administrators and teachers browse, preview and download. Nobody but the server ever
// touches the credential, and the connection is read-only, so Aulensia cannot alter the owner's Drive even by a bug.
const BookLibrary = require('../models/BookLibrary');
const D = require('../utils/library/drive');
const { audit } = require('../utils/audit');

const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const bad = (res, s, message, extra) => res.status(s).json({ message, ...(extra || {}) });
const wrap = (label, fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) {
    if (e.code && String(e.code).startsWith('DRIVE_')) return bad(res, e.code === 'DRIVE_NOT_SHARED' ? 404 : e.code === 'DRIVE_UNREACHABLE' ? 503 : 422, e.message, { code: e.code });
    console.error(`library ${label}:`, e);
    if (!res.headersSent) res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
};

const one = async () => (await BookLibrary.findOne({})) || BookLibrary.create({});
const creds = (lib) => { if (!lib.sealedKey) throw Object.assign(new Error('No Drive has been connected yet.'), { code: 'DRIVE_API' }); return D.openKey(lib.sealedKey); };

// What the owner sees. The key is never part of it.
const ownerView = (l) => ({
  enabled: l.enabled, label: l.label, rootFolderId: l.rootFolderId, rootName: l.rootName,
  serviceAccount: l.serviceAccount, connected: !!l.sealedKey, allowDownload: l.allowDownload, note: l.note,
  lastCheckedAt: l.lastCheckedAt, lastCheckOk: l.lastCheckOk, lastCheckMessage: l.lastCheckMessage,
  updatedByName: l.updatedByName,
});

/* ───────────────────────── the owner's side ───────────────────────── */

exports.settings = wrap('settings', async (req, res) => {
  const l = await one();
  res.json({
    library: ownerView(l),
    howTo: [
      'In Google Cloud, make a service account and download its JSON key. It needs no roles and no permissions of its own.',
      'In Google Drive, share the books folder with the service account’s address, as Viewer.',
      'Paste the whole JSON key file below, and the folder’s id or its link.',
      'Press Check the connection. Nothing is shown to schools until you switch it on.',
    ],
    why: 'A service account is used rather than an email and a password because Google does not let programs sign in with a password, and a shared password in a database is a leak waiting to happen. You can withdraw the sharing from Google at any time and this stops working at once, with nothing to undo here.',
  });
});

// A person pastes a link or an id; take either.
const folderIdFrom = (raw) => {
  const s = txt(raw, 400);
  const m = /\/folders\/([a-zA-Z0-9_-]{10,})/.exec(s) || /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(s);
  return m ? m[1] : (/^[a-zA-Z0-9_-]{10,}$/.test(s) ? s : '');
};

exports.connect = wrap('connect', async (req, res) => {
  const l = await one();
  const body = req.body || {};
  const rootFolderId = folderIdFrom(body.folder);
  if (!rootFolderId) return bad(res, 400, 'Give the folder’s link or its id.');

  let c;
  if (body.keyFile) c = D.readKeyFile(body.keyFile);
  else if (l.sealedKey) c = D.openKey(l.sealedKey);
  else return bad(res, 400, 'Paste the service account’s JSON key file.');

  const out = await D.check(c, rootFolderId);   // throws with a plain reason if the sharing is missing
  if (body.keyFile) { D.forget(c.clientEmail); l.sealedKey = D.sealKey(c); }
  l.serviceAccount = c.clientEmail;
  l.rootFolderId = rootFolderId;
  l.rootName = out.rootName;
  l.label = txt(body.label, 80) || l.label || 'Book library';
  l.note = txt(body.note, 500);
  if (body.allowDownload !== undefined) l.allowDownload = !!body.allowDownload;
  l.lastCheckedAt = new Date(); l.lastCheckOk = true;
  l.lastCheckMessage = `${out.rootName}: ${out.folders} folder${out.folders === 1 ? '' : 's'} and ${out.files} file${out.files === 1 ? '' : 's'} at the top.`;
  l.updatedByName = req.actorName || 'Platform owner';
  await l.save();
  await audit(req, { action: 'library.connect', entityType: 'BookLibrary', entityId: l._id, detail: { serviceAccount: c.clientEmail, rootFolderId } });
  res.json({ library: ownerView(l), check: out });
});

exports.check = wrap('check', async (req, res) => {
  const l = await one();
  if (!l.sealedKey || !l.rootFolderId) return bad(res, 400, 'Connect a Drive first.');
  try {
    const out = await D.check(creds(l), l.rootFolderId);
    l.lastCheckedAt = new Date(); l.lastCheckOk = true;
    l.lastCheckMessage = `${out.rootName}: ${out.folders} folder${out.folders === 1 ? '' : 's'} and ${out.files} file${out.files === 1 ? '' : 's'} at the top.`;
    await l.save();
    res.json({ ok: true, check: out, library: ownerView(l) });
  } catch (e) {
    l.lastCheckedAt = new Date(); l.lastCheckOk = false; l.lastCheckMessage = e.message;
    await l.save();
    res.status(422).json({ ok: false, message: e.message, code: e.code || 'DRIVE_API', library: ownerView(l) });
  }
});

exports.setEnabled = wrap('setEnabled', async (req, res) => {
  const l = await one();
  const on = !!req.body?.enabled;
  if (on && (!l.sealedKey || !l.rootFolderId)) return bad(res, 422, 'Connect a Drive and check it before switching it on.');
  if (on && l.lastCheckOk !== true) return bad(res, 422, 'The last check did not pass. Fix that before switching it on.');
  l.enabled = on; l.updatedByName = req.actorName || 'Platform owner';
  await l.save();
  await audit(req, { action: on ? 'library.enable' : 'library.disable', entityType: 'BookLibrary', entityId: l._id });
  res.json({ library: ownerView(l) });
});

exports.disconnect = wrap('disconnect', async (req, res) => {
  const l = await one();
  if (l.serviceAccount) D.forget(l.serviceAccount);
  l.enabled = false; l.sealedKey = ''; l.serviceAccount = ''; l.rootFolderId = ''; l.rootName = '';
  l.lastCheckOk = null; l.lastCheckMessage = ''; l.updatedByName = req.actorName || 'Platform owner';
  await l.save();
  await audit(req, { action: 'library.disconnect', entityType: 'BookLibrary', entityId: l._id });
  res.json({ library: ownerView(l), note: 'The key has been forgotten. Remove the sharing in Google too, so nothing is left pointing at your Drive.' });
});

/* ───────────────────────── what a school sees ───────────────────────── */

const openForSchools = async () => {
  const l = await BookLibrary.findOne({});
  if (!l || !l.enabled || !l.sealedKey || !l.rootFolderId) return null;
  return l;
};

exports.browse = wrap('browse', async (req, res) => {
  const l = await openForSchools();
  if (!l) return res.json({ available: false, items: [], note: 'No book library has been shared with schools yet.' });
  const folder = txt(req.query.folder, 120) || l.rootFolderId;
  const out = await D.list(creds(l), folder, { pageToken: txt(req.query.pageToken, 300) || null, search: txt(req.query.q, 60) });
  res.json({
    available: true,
    label: l.label,
    note: l.note,
    rootFolderId: l.rootFolderId,
    atRoot: folder === l.rootFolderId,
    allowDownload: l.allowDownload,
    items: out.items,
    nextPageToken: out.nextPageToken,
  });
});

exports.download = wrap('download', async (req, res) => {
  const l = await openForSchools();
  if (!l) return bad(res, 404, 'No book library has been shared with schools.');
  if (!l.allowDownload) return bad(res, 403, 'The library is open to read, but downloading has been switched off.');
  const c = creds(l);
  const info = await D.meta(c, txt(req.params.id, 120));
  if (info.mimeType === D.FOLDER) return bad(res, 400, 'That is a folder, not a file.');

  const up = await D.download(c, info.id);
  res.setHeader('Content-Type', info.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${String(info.name || 'book').replace(/["\\\r\n]/g, '')}"`);
  if (info.size) res.setHeader('Content-Length', String(info.size));
  await audit(req, { action: 'library.download', entityType: 'BookLibrary', entityId: l._id, schoolId: req.user.schoolId, detail: { fileId: info.id, name: info.name } });

  const reader = up.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!res.write(Buffer.from(value))) await new Promise((r) => res.once('drain', r));
  }
  res.end();
});
