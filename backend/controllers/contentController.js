// The content library, and the terms each piece may be used under (M03).
//
// The product already holds a publisher's copyrighted series, so this file is written on the
// assumption that the interesting question is never "where is the file" but "who may have it".
// Every path that could hand bytes or a link to somebody asks utils/content/repository for
// permission first, and the list endpoint drops the link out of a refused item rather than
// returning it with a flag — a flag is a thing a client can ignore.
const mongoose = require('../lib/pgdoc');
const { sendFailure } = require('../utils/httpError');
const ContentItem = require('../models/ContentItem');
const StoredFile = require('../models/StoredFile');
const Lesson = require('../models/Lesson');
const CurOutcome = require('../models/CurOutcome');
const R = require('../utils/content/repository');
const SD = require('../utils/schoolDay');

const bad = (res, code, message) => res.status(code).json({ message });
const sid = (v) => (v == null ? '' : String(v));
const clean = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const STAFF = new Set(['admin', 'teacher', 'superadmin', 'director']);

exports.meta = async (req, res) => {
  try {
    res.json({
      licences: ContentItem.LICENCES,
      reach: ContentItem.REACH,
      // Said plainly, because a teacher choosing 'fair-use' is making a judgement and should know it.
      licenceHelp: {
        owned: 'The school made this.',
        'public-domain': 'Out of copyright, or released without restriction.',
        licensed: 'Bought or granted. Record the terms, and the date the licence ends.',
        permission: 'The rights holder said yes. Record who, when, and in what words.',
        'fair-use': 'A judgement the school is making. Record the reasoning — it is the school that will answer for it.',
        unknown: 'Nobody has established the terms. Items like this are not shown to anyone until somebody does.',
      },
    });
  } catch (e) { sendFailure(res, e); }
};

exports.list = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const today = await SD.today(schoolId);
    const q = { schoolId };
    if (req.query.all !== '1') q.current = true;
    if (req.query.folder) q.folder = clean(req.query.folder, 400);
    if (req.query.licence) q.licence = clean(req.query.licence, 30);
    if (req.query.state && STAFF.has(role)) q.state = clean(req.query.state, 20);

    let items = await ContentItem.find(q);
    if (req.query.outcomeId) items = items.filter((i) => (i.outcomeIds || []).map(sid).includes(sid(req.query.outcomeId)));
    if (req.query.collection) items = items.filter((i) => (i.collections || []).includes(req.query.collection));
    if (req.query.topic) items = items.filter((i) => (i.topics || []).includes(req.query.topic));

    // Full-text search over what this person is allowed to see, and nothing else — so a learner
    // cannot discover the existence of staff material by searching for a word in it.
    const term = clean(req.query.q, 120).toLowerCase();
    const visible = items.filter((i) => R.mayView(i, role, today));
    const found = term
      ? visible.filter((i) => [i.title, i.titleUr, i.description, i.body, i.transcript, i.captionsText, (i.topics || []).join(' '), (i.collections || []).join(' ')]
        .some((f) => String(f || '').toLowerCase().includes(term)))
      : visible;

    res.json({
      today,
      total: found.length,
      hidden: items.length - visible.length,     // a count, never the titles
      items: found
        .sort((a, b) => String(a.folder).localeCompare(String(b.folder)) || String(a.title).localeCompare(String(b.title)))
        .slice(0, 300)
        .map((i) => R.publicShape(i, role, today)),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.folders = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const today = await SD.today(schoolId);
    const items = (await ContentItem.find({ schoolId, current: true })).filter((i) => R.mayView(i, role, today));
    const counts = {};
    for (const i of items) counts[i.folder || '/'] = (counts[i.folder || '/'] || 0) + 1;
    const collections = {};
    for (const i of items) for (const c of (i.collections || [])) collections[c] = (collections[c] || 0) + 1;
    res.json({
      folders: Object.entries(counts).map(([path, n]) => ({ path, items: n })).sort((a, b) => a.path.localeCompare(b.path)),
      collections: Object.entries(collections).map(([name, n]) => ({ name, items: n })).sort((a, b) => b.items - a.items),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.get = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const today = await SD.today(schoolId);
    const item = await ContentItem.findById(req.params.id);
    if (!item || sid(item.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such item.');
    if (!R.mayView(item, role, today)) return bad(res, 403, R.refusalFor(item, role, today));
    const outcomes = (item.outcomeIds || []).length ? await CurOutcome.find({ _id: { $in: item.outcomeIds } }) : [];
    res.json({
      item: R.publicShape(item, role, today),
      body: item.source === 'text' ? item.body : '',
      transcript: item.transcript || '',
      captions: item.captionsText || '',
      outcomes: outcomes.map((o) => ({ _id: o._id, code: o.code, statement: o.statement })),
      versions: STAFF.has(role) ? await R.chainOf(schoolId, item._id) : [],
      missingForAccess: R.accessibilityGaps(item),
    });
  } catch (e) { sendFailure(res, e); }
};

exports.create = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const name = req.actorName || '';
    const b = req.body || {};
    if (!clean(b.title)) return bad(res, 400, 'An item needs a title.');
    const source = clean(b.source, 10);
    if (!['file', 'drive', 'link', 'text'].includes(source)) return bad(res, 400, 'Where is this item — a file, a Drive file, a link, or typed text?');
    if (source === 'file' && !b.storedFileId) return bad(res, 400, 'Which uploaded file?');
    if (source === 'drive' && !clean(b.driveFileId)) return bad(res, 400, 'Which Drive file?');
    if (source === 'link' && !clean(b.url, 2000)) return bad(res, 400, 'What is the link?');
    if (source === 'text' && !clean(b.body, 50000)) return bad(res, 400, 'There is nothing in it.');

    let mimeType = clean(b.mimeType, 120);
    let sizeBytes = Number(b.sizeBytes) || 0;
    if (source === 'file') {
      const f = await StoredFile.findById(b.storedFileId);
      if (!f || sid(f.schoolId) !== sid(schoolId)) return bad(res, 404, 'That uploaded file does not exist.');
      mimeType = f.mimeType || mimeType;
      sizeBytes = f.size || sizeBytes;
    }

    const item = new ContentItem({
      schoolId,
      title: clean(b.title),
      titleUr: clean(b.titleUr),
      description: clean(b.description, 4000),
      source,
      storedFileId: source === 'file' ? b.storedFileId : null,
      driveFileId: source === 'drive' ? clean(b.driveFileId, 200) : '',
      url: source === 'link' ? clean(b.url, 2000) : '',
      body: source === 'text' ? clean(b.body, 50000) : '',
      mimeType,
      sizeBytes,
      durationSeconds: Number(b.durationSeconds) || 0,
      folder: clean(b.folder, 400) || '/',
      collections: Array.isArray(b.collections) ? b.collections.map((c) => clean(c, 80)).filter(Boolean).slice(0, 20) : [],
      topics: Array.isArray(b.topics) ? b.topics.map((t) => clean(t, 80)).filter(Boolean).slice(0, 30) : [],
      outcomeIds: Array.isArray(b.outcomeIds) ? b.outcomeIds.slice(0, 60) : [],
      textbookId: b.textbookId || null,
      chapterNo: Number(b.chapterNo) || 0,
      subjectId: b.subjectId || null,
      grades: Array.isArray(b.grades) ? b.grades.map((g) => clean(g, 12)).filter(Boolean).slice(0, 30) : [],
      language: clean(b.language, 8) || 'en',
      licence: ContentItem.LICENCES.includes(b.licence) ? b.licence : 'unknown',
      licenceNote: clean(b.licenceNote, 4000),
      attribution: clean(b.attribution, 400),
      rightsHolder: clean(b.rightsHolder, 200),
      expiresOn: /^\d{4}-\d{2}-\d{2}$/.test(clean(b.expiresOn, 10)) ? clean(b.expiresOn, 10) : '',
      usableBy: ContentItem.REACH.includes(b.usableBy) ? b.usableBy : 'school',
      mayDownload: !!b.mayDownload,
      altText: clean(b.altText, 1000),
      captionsText: clean(b.captionsText, 200000),
      transcript: clean(b.transcript, 200000),
      accessibilityNote: clean(b.accessibilityNote, 2000),
      addedById: userId,
      addedByName: name || '',
    });
    R.markAccessibility(item);
    await item.save();

    const gaps = R.accessibilityGaps(item);
    res.status(201).json({
      item: R.publicShape(item, req.user.role, await SD.today(schoolId)),
      // Said at the moment of adding, when the person still has the material in front of them.
      note: item.licence === 'unknown'
        ? 'This is saved, but nobody is shown it until its terms are recorded — including you, on the learner-facing screens.'
        : '',
      missingForAccess: gaps,
    });
  } catch (e) { sendFailure(res, e); }
};

// Editing the record. Changing what the item *is* makes a new version instead; see `revise`.
exports.update = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const item = await ContentItem.findById(req.params.id);
    if (!item || sid(item.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such item.');
    const b = req.body || {};
    for (const f of ['title', 'titleUr', 'attribution', 'rightsHolder', 'folder']) {
      if (b[f] !== undefined) item[f] = clean(b[f], 400);
    }
    for (const f of ['description', 'licenceNote', 'accessibilityNote']) {
      if (b[f] !== undefined) item[f] = clean(b[f], 4000);
    }
    for (const f of ['altText']) if (b[f] !== undefined) item[f] = clean(b[f], 1000);
    for (const f of ['captionsText', 'transcript']) if (b[f] !== undefined) item[f] = clean(b[f], 200000);
    if (b.licence !== undefined && ContentItem.LICENCES.includes(b.licence)) item.licence = b.licence;
    if (b.usableBy !== undefined && ContentItem.REACH.includes(b.usableBy)) item.usableBy = b.usableBy;
    if (b.mayDownload !== undefined) item.mayDownload = !!b.mayDownload;
    if (b.expiresOn !== undefined) item.expiresOn = /^\d{4}-\d{2}-\d{2}$/.test(clean(b.expiresOn, 10)) ? clean(b.expiresOn, 10) : '';
    if (Array.isArray(b.collections)) item.collections = b.collections.map((c) => clean(c, 80)).filter(Boolean).slice(0, 20);
    if (Array.isArray(b.topics)) item.topics = b.topics.map((t) => clean(t, 80)).filter(Boolean).slice(0, 30);
    if (Array.isArray(b.outcomeIds)) item.outcomeIds = b.outcomeIds.slice(0, 60);
    if (Array.isArray(b.grades)) item.grades = b.grades.map((g) => clean(g, 12)).filter(Boolean).slice(0, 30);

    if (b.state !== undefined) {
      if (!['Draft', 'Published', 'Withdrawn'].includes(b.state)) return bad(res, 400, 'That is not a state an item can be in.');
      if (b.state === 'Published' && item.licence === 'unknown') {
        return bad(res, 400, 'Record what this may be used for before publishing it.');
      }
      item.state = b.state;
      if (b.state === 'Withdrawn') item.withdrawnReason = clean(b.withdrawnReason, 1000);
    }
    R.markAccessibility(item);
    await item.save();
    res.json({ item: R.publicShape(item, req.user.role, await SD.today(schoolId)), missingForAccess: R.accessibilityGaps(item) });
  } catch (e) { sendFailure(res, e); }
};

// A new version, so a lesson that pointed at the old one keeps pointing at the old one.
exports.revise = async (req, res) => {
  try {
    const { schoolId, userId } = req.user;
    const name = req.actorName || '';
    const item = await ContentItem.findById(req.params.id);
    if (!item || sid(item.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such item.');
    if (!item.current) return bad(res, 400, 'That is not the current version. Revise the current one.');
    const b = req.body || {};
    const changes = {};
    for (const f of ['title', 'description', 'storedFileId', 'driveFileId', 'url', 'body', 'mimeType', 'altText', 'captionsText', 'transcript', 'licenceNote']) {
      if (b[f] !== undefined) changes[f] = f === 'storedFileId' ? b[f] : clean(b[f], 200000);
    }
    if (b.sizeBytes !== undefined) changes.sizeBytes = Number(b.sizeBytes) || 0;
    changes.state = 'Draft';
    const next = await R.newVersion(item, changes, { id: userId, name });
    res.status(201).json({ item: R.publicShape(next, req.user.role, await SD.today(schoolId)), supersedes: item._id, version: next.version });
  } catch (e) { sendFailure(res, e); }
};

// The bytes. Checked again here, because this is the request that actually hands something over.
exports.download = async (req, res) => {
  try {
    const { schoolId, role } = req.user;
    const today = await SD.today(schoolId);
    const item = await ContentItem.findById(req.params.id);
    if (!item || sid(item.schoolId) !== sid(schoolId)) return bad(res, 404, 'No such item.');
    if (!R.mayView(item, role, today)) return bad(res, 403, R.refusalFor(item, role, today));
    if (!R.mayDownload(item, role, today)) {
      return bad(res, 403, item.mayDownload
        ? R.refusalFor(item, role, today) || 'This may be read here but not kept.'
        : 'This may be read here but not downloaded.');
    }
    if (item.source !== 'file' || !item.storedFileId) {
      return res.json({ open: item.source === 'drive' ? { drive: item.driveFileId } : { url: item.url }, credit: R.creditFor(item) });
    }
    const f = await StoredFile.findById(item.storedFileId);
    if (!f) return bad(res, 404, 'The file behind this item is missing.');
    res.setHeader('Content-Type', f.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${String(f.originalName || 'file').replace(/[^\w.\- ]/g, '_')}"`);
    if (R.creditFor(item)) res.setHeader('X-Attribution', R.creditFor(item).replace(/[^\x20-\x7e]/g, ''));
    res.send(f.data);
  } catch (e) { sendFailure(res, e); }
};

// ── the two lists somebody has to work through ──────────────────────────────

exports.accessibilityQueue = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const rows = await R.repairQueue(schoolId);
    res.json({
      total: rows.length,
      // Ordered so that the published, most-used items come first: those are the ones already
      // failing somebody today.
      items: rows,
    });
  } catch (e) { sendFailure(res, e); }
};

exports.licenceReview = async (req, res) => {
  try {
    const { schoolId } = req.user;
    res.json(await R.expiringSoon(schoolId, { days: Number(req.query.days) || 60 }));
  } catch (e) { sendFailure(res, e); }
};

// Withdraw everything whose licence has run out. Run from the daily cron and by hand; it never
// deletes, because a school needs to see what it has lost.
exports.reclaim = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const today = await SD.today(schoolId);
    const items = await ContentItem.find({ schoolId, current: true, state: 'Published' });
    const over = items.filter((i) => i.expiresOn && i.expiresOn < today);
    for (const i of over) {
      i.state = 'Withdrawn';
      i.withdrawnReason = `The licence ended on ${i.expiresOn}.`;
      await i.save();
    }
    res.json({ today, withdrawn: over.length, titles: over.slice(0, 20).map((i) => i.title) });
  } catch (e) { sendFailure(res, e); }
};

// How many lessons point at each item, recounted rather than trusted, so a stale `uses` cannot
// make an item look safe to withdraw.
exports.recount = async (req, res) => {
  try {
    const { schoolId } = req.user;
    const lessons = await Lesson.find({ schoolId });
    const used = new Map();
    for (const l of lessons) for (const c of (l.contentIds || [])) used.set(sid(c), (used.get(sid(c)) || 0) + 1);
    const items = await ContentItem.find({ schoolId });
    let changed = 0;
    for (const i of items) {
      const n = used.get(sid(i._id)) || 0;
      if ((i.uses || 0) !== n) { i.uses = n; await i.save(); changed += 1; }
    }
    res.json({ items: items.length, corrected: changed });
  } catch (e) { sendFailure(res, e); }
};
