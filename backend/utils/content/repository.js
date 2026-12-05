// Who may see a piece of content, who may keep a copy, and when that stops being true.
//
// The decision is made here, once, and the controller asks rather than deciding for itself —
// because there are four ways to reach a content item (list, preview, download, inside a lesson)
// and a rule enforced in three of them is not a rule.
//
// Two of these are judgements the school has made and recorded, not facts: 'fair-use' and
// 'permission'. Nothing here second-guesses them. What it does refuse is 'unknown', because an
// item nobody has looked at the terms of is the one most likely to be a publisher's book.
const ContentItem = require('../../models/ContentItem');
const SD = require('../schoolDay');

const { REACH } = ContentItem;

// Which audiences each role is inside.
//
// Written as sets rather than as a comparison, because "how far an item travels" is not a ladder a
// role can be placed on: `school` means staff only and `learners` is wider, so ranking them would
// let a learner open staff material by being further along. A teacher is inside every published
// audience, since staff should be able to see what learners and families are shown; a learner is
// not inside `school`.
const AUDIENCES_OF_ROLE = {
  superadmin: new Set(REACH),                                  // every band, drafts included below
  admin: new Set(REACH),
  director: new Set(REACH),
  teacher: new Set(['school', 'learners', 'families', 'public']),
  student: new Set(['learners', 'public']),
  parent: new Set(['families', 'public']),
  agent: new Set(['public']),
};

// Kept under its old name because the rest of the file and its tests ask the same question.
const REACH_OF_ROLE = AUDIENCES_OF_ROLE;

// An administrator and a superadmin can see everything the school holds, including drafts —
// somebody has to be able to audit the shelf. Everyone else sees published items only.
const SEES_DRAFTS = new Set(['admin', 'superadmin', 'director']);

const canReach = (role, usableBy) => {
  const mine = AUDIENCES_OF_ROLE[role] || AUDIENCES_OF_ROLE.student;
  return mine.has(usableBy);
};

const expired = (item, today) => !!(item.expiresOn && today && item.expiresOn < today);

// Downloading is a separate permission from viewing, and two licences never grant it however the
// item is flagged: an item whose terms nobody has established, and one whose licence has run out.
const mayDownload = (item, role, today) => {
  if (!item.mayDownload) return false;
  if (item.licence === 'unknown') return false;
  if (expired(item, today)) return false;
  return canReach(role, item.usableBy);
};

const mayView = (item, role, today) => {
  if (item.state === 'Withdrawn') return SEES_DRAFTS.has(role);
  if (item.state === 'Draft' && !SEES_DRAFTS.has(role)) return false;
  if (item.licence === 'unknown' && !SEES_DRAFTS.has(role)) return false;
  if (expired(item, today) && !SEES_DRAFTS.has(role)) return false;
  return canReach(role, item.usableBy);
};

// The reason, in words, for a refusal — so a screen can say why instead of showing a locked icon.
const refusalFor = (item, role, today) => {
  if (item.state === 'Withdrawn') return 'This was withdrawn from the library.';
  if (item.state === 'Draft') return 'This has not been published yet.';
  if (item.licence === 'unknown') return 'Nobody has recorded what this may be used for, so it is not shown until somebody does.';
  if (expired(item, today)) return `The licence for this ended on ${item.expiresOn}.`;
  if (!canReach(role, item.usableBy)) return 'This was not published to you.';
  return '';
};

// The credit line that has to travel with the item, assembled from what was recorded. Returned
// with every view, because an attribution kept in a field nobody shows is not an attribution.
const creditFor = (item) => {
  const bits = [];
  if (item.attribution) bits.push(item.attribution);
  else if (item.rightsHolder) bits.push(`© ${item.rightsHolder}`);
  const named = {
    'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC',
    'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'public-domain': 'Public domain',
  }[item.licence];
  if (named) bits.push(named);
  return bits.join(' · ');
};

// What a person is shown. The bytes are never in here; a download is a separate request that is
// checked again.
const publicShape = (item, role, today) => ({
  _id: item._id,
  title: item.title,
  titleUr: item.titleUr,
  description: item.description,
  source: item.source,
  mimeType: item.mimeType,
  sizeBytes: item.sizeBytes,
  durationSeconds: item.durationSeconds,
  folder: item.folder,
  collections: item.collections || [],
  topics: item.topics || [],
  outcomeIds: item.outcomeIds || [],
  grades: item.grades || [],
  language: item.language,
  licence: item.licence,
  credit: creditFor(item),
  expiresOn: item.expiresOn || '',
  usableBy: item.usableBy,
  version: item.version,
  current: item.current,
  state: item.state,
  altText: item.altText || '',
  hasCaptions: !!(item.captionsText || item.captionsFileId),
  hasTranscript: !!item.transcript,
  mayDownload: mayDownload(item, role, today),
  uses: item.uses || 0,
  // The link is only handed over when the item may actually be opened, so a refused item cannot
  // be fetched by reading the list response.
  url: mayView(item, role, today) && item.source === 'link' ? item.url : '',
  driveFileId: mayView(item, role, today) && item.source === 'drive' ? item.driveFileId : '',
});

// ── accessibility ───────────────────────────────────────────────────────────

// What is missing for somebody who cannot see or hear this item. Derived rather than stored as a
// flag a person ticks, because the honest answer depends on what kind of file it is: an image
// needs alt text, a video needs captions, audio needs a transcript.
const accessibilityGaps = (item) => {
  const mime = String(item.mimeType || '').toLowerCase();
  const gaps = [];
  const isImage = mime.startsWith('image/');
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');
  if (isImage && !item.altText) gaps.push('alt text');
  if (isVideo && !(item.captionsText || item.captionsFileId)) gaps.push('captions');
  if (isAudio && !item.transcript) gaps.push('a transcript');
  if (isVideo && !item.transcript) gaps.push('a transcript');
  return gaps;
};

// Set on every save, so the repair queue is a plain indexed query rather than a scan.
const markAccessibility = (item) => {
  item.needsAccessibilityWork = accessibilityGaps(item).length > 0;
  return item;
};

// The queue a person actually works through: what is missing, worst first, published before draft,
// because a published item with no captions is already failing somebody.
const repairQueue = async (schoolId, { limit = 100 } = {}) => {
  const items = await ContentItem.find({ schoolId, current: true, needsAccessibilityWork: true });
  const rows = items.map((i) => ({
    _id: i._id, title: i.title, mimeType: i.mimeType, state: i.state,
    folder: i.folder, missing: accessibilityGaps(i), uses: i.uses || 0,
  })).filter((r) => r.missing.length);
  rows.sort((a, b) => (b.state === 'Published') - (a.state === 'Published')
    || (b.uses - a.uses) || (b.missing.length - a.missing.length));
  return rows.slice(0, limit);
};

// ── licences over time ──────────────────────────────────────────────────────

// What is about to stop being usable. A school that finds out on the day is a school whose
// teachers find out in a lesson, so the window is wide by default.
const expiringSoon = async (schoolId, { days = 60 } = {}) => {
  const today = await SD.today(schoolId);
  const until = new Date(new Date(`${today}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
  const items = await ContentItem.find({ schoolId, current: true });
  const withDate = items.filter((i) => i.expiresOn);
  return {
    today,
    until,
    gone: withDate.filter((i) => i.expiresOn < today).map((i) => ({ _id: i._id, title: i.title, expiresOn: i.expiresOn, uses: i.uses || 0 })),
    soon: withDate.filter((i) => i.expiresOn >= today && i.expiresOn <= until)
      .sort((a, b) => String(a.expiresOn).localeCompare(String(b.expiresOn)))
      .map((i) => ({ _id: i._id, title: i.title, expiresOn: i.expiresOn, uses: i.uses || 0 })),
    unknown: items.filter((i) => i.licence === 'unknown').map((i) => ({ _id: i._id, title: i.title, folder: i.folder })),
  };
};

// ── versions ────────────────────────────────────────────────────────────────

// A new version is a new record pointing back at the old one, and the old one stops being current
// without being deleted. A lesson that pointed at version 2 still points at version 2.
const newVersion = async (item, changes, who) => {
  const base = item.toObject ? item.toObject() : { ...item };
  delete base._id; delete base.createdAt; delete base.updatedAt;
  const next = new ContentItem({
    ...base,
    ...changes,
    version: (item.version || 1) + 1,
    supersedes: item._id,
    current: true,
    uses: 0,
    addedById: who?.id || item.addedById,
    addedByName: who?.name || item.addedByName,
  });
  markAccessibility(next);
  await next.save();
  item.current = false;
  await item.save();
  return next;
};

const chainOf = async (schoolId, itemId) => {
  const all = await ContentItem.find({ schoolId });
  const byId = new Map(all.map((i) => [String(i._id), i]));
  const start = byId.get(String(itemId));
  if (!start) return [];
  const back = [];
  let cur = start;
  while (cur && cur.supersedes && byId.get(String(cur.supersedes))) { cur = byId.get(String(cur.supersedes)); back.unshift(cur); }
  const forward = [];
  let head = start;
  for (;;) {
    const nxt = all.find((i) => String(i.supersedes) === String(head._id));
    if (!nxt) break;
    forward.push(nxt); head = nxt;
  }
  return [...back, start, ...forward].map((i) => ({
    _id: i._id, version: i.version, state: i.state, current: i.current,
    addedByName: i.addedByName, createdAt: i.createdAt,
  }));
};

module.exports = {
  AUDIENCES_OF_ROLE, REACH_OF_ROLE, SEES_DRAFTS, canReach, expired, mayView, mayDownload, refusalFor,
  creditFor, publicShape, accessibilityGaps, markAccessibility, repairQueue,
  expiringSoon, newVersion, chainOf,
};
