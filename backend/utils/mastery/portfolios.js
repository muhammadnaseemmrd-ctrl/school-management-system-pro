// Who may see a learner's portfolio, and for how long.
//
// A portfolio holds a child's photographs, their voice, and writing about themselves. So the
// default is that nobody sees it, and every widening is a deliberate act that leaves a record.
//
// Two rules here are about time rather than permission. A share link expires, because a link to a
// child's work that works forever outlives the reason it was made. And a guardian's view is a
// window, because a learner who turns eighteen, or who has reason not to show a parent a piece of
// reflective writing, should not have that settled by a flag set when they were eleven.
const crypto = require('crypto');
const Portfolio = require('../../models/Portfolio');
const PortfolioEntry = require('../../models/PortfolioEntry');

const sid = (v) => (v == null ? '' : String(v));
const dayAdd = (key, n) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

// How long a school keeps a learner's work after they ask for it to be removed. Not instant,
// because a school has records it must be able to produce for a period; not indefinite, because
// the work is theirs.
const RETENTION_DAYS = 30;

const newToken = () => crypto.randomBytes(24).toString('base64url');

// Whether a guardian's window is open today.
const guardianWindowOpen = (portfolio, todayKey) => {
  const w = portfolio.guardianWindow || {};
  if (!w.from && !w.to) return portfolio.visibleTo === 'guardians' || portfolio.visibleTo === 'school';
  if (w.from && todayKey < w.from) return false;
  if (w.to && todayKey > w.to) return false;
  return true;
};

// Can this person see the portfolio at all, and why not if not.
const mayView = (portfolio, { role, userId, todayKey, shareToken = '' }) => {
  if (!portfolio) return { ok: false, why: 'There is no portfolio here.' };
  if (portfolio.state === 'Archived' && role !== 'admin') return { ok: false, why: 'This portfolio has been archived.' };

  // The learner always sees their own.
  if (role === 'student' && sid(userId) === sid(portfolio.studentId)) return { ok: true, as: 'owner' };

  // A live share link, which is how work reaches a university or an employer.
  if (shareToken) {
    const share = (portfolio.shares || []).find((s) => s.token === shareToken);
    if (!share) return { ok: false, why: 'That link is not one of this portfolio’s.' };
    if (share.revokedAt) return { ok: false, why: 'That link was withdrawn.' };
    if (share.expiresOn && todayKey > share.expiresOn) {
      return { ok: false, why: `That link expired on ${share.expiresOn}. Links to a learner’s work are given an end date on purpose.` };
    }
    return { ok: true, as: 'link', share };
  }

  if (role === 'admin') return { ok: true, as: 'admin' };
  if (role === 'teacher') {
    if (['teachers', 'guardians', 'school', 'link'].includes(portfolio.visibleTo)) return { ok: true, as: 'teacher' };
    return { ok: false, why: 'The learner has not shared this with staff.' };
  }
  if (role === 'parent') {
    if (!['guardians', 'school'].includes(portfolio.visibleTo)) return { ok: false, why: 'The learner has not shared this with their family.' };
    if (!guardianWindowOpen(portfolio, todayKey)) {
      const w = portfolio.guardianWindow || {};
      return { ok: false, why: w.to && todayKey > w.to ? `Family access to this ended on ${w.to}.` : 'Family access to this has not opened yet.' };
    }
    return { ok: true, as: 'guardian' };
  }
  return { ok: false, why: 'This is not shared with you.' };
};

// What of an entry each kind of viewer gets.
//
// A draft is the learner's alone, whatever the portfolio says — reflective writing in progress is
// not something to have read over your shoulder. And a share link never carries an attachment that
// shows the child's face or voice: a link that leaves the school should not be handing out a
// photograph of a minor.
const entryFor = (entry, as) => {
  if (entry.state === 'Draft' && as !== 'owner' && as !== 'admin') return null;

  const attachments = (entry.attachments || []).filter((a) => {
    if (as !== 'link') return true;
    return a.privacy === 'work';
  });
  const dropped = (entry.attachments || []).length - attachments.length;

  return {
    _id: entry._id,
    title: entry.title,
    body: entry.body,
    reflection: as === 'guardian' || as === 'link' ? (entry.reflection || '') : entry.reflection,
    outcomeIds: entry.outcomeIds || [],
    skills: entry.skills || [],
    state: entry.state,
    publishedOn: entry.publishedOn || '',
    declaredOwn: entry.declaredOwn,
    sourcesNote: entry.sourcesNote || '',
    attachments: attachments.map((a) => ({
      storedFileId: a.storedFileId, name: a.name, mimeType: a.mimeType,
      sizeBytes: a.sizeBytes, privacy: a.privacy, altText: a.altText || '',
    })),
    // Said rather than silently done, so whoever shared the link knows what the recipient sees.
    withheld: dropped ? `${dropped} attachment${dropped === 1 ? '' : 's'} held back: a shared link does not carry anything showing a learner’s face or voice.` : '',
    comments: (entry.comments || [])
      .filter((c) => as === 'owner' || as === 'admin' || as === 'teacher' || (as === 'guardian' && c.visibleToGuardian))
      .map((c) => ({ byName: c.byName, at: c.at, text: c.text })),
  };
};

// Making a share link. An expiry is required: a link with no end date is the thing this model
// exists to prevent.
const makeShare = (portfolio, { label, expiresOn, byName, todayKey, days = 90 }) => {
  const token = newToken();
  const share = {
    token,
    label: String(label || '').slice(0, 120),
    expiresOn: expiresOn || dayAdd(todayKey, days),
    createdOn: todayKey,
    createdByName: byName || '',
    views: 0,
  };
  portfolio.shares = [...(portfolio.shares || []), share].slice(-20);
  return share;
};

// A learner asking for their work to be removed. Recorded with the day it falls due, so the school
// has its retention period and the learner has a date rather than a maybe.
const requestDeletion = (portfolio, { reason, todayKey }) => {
  portfolio.deletionRequestedOn = todayKey;
  portfolio.deletionRequestedReason = String(reason || '').slice(0, 1000);
  portfolio.deletionDueOn = dayAdd(todayKey, RETENTION_DAYS);
  // Every live link is withdrawn at once: continuing to serve work somebody has asked to remove
  // would make the request meaningless for the month it is pending.
  portfolio.shares = (portfolio.shares || []).map((s) => (s.revokedAt ? s : {
    ...(s.toObject ? s.toObject() : s),
    revokedAt: new Date(),
    revokedReason: 'The learner asked for their portfolio to be removed.',
  }));
  return { dueOn: portfolio.deletionDueOn, retentionDays: RETENTION_DAYS };
};

// What is due to be removed. Run by hand or from the daily sweep.
const dueForDeletion = async (schoolId, todayKey) => {
  const all = await Portfolio.find({ schoolId });
  return all.filter((p) => p.deletionDueOn && p.deletionDueOn <= todayKey && !p.deletionHeldReason);
};

module.exports = {
  RETENTION_DAYS, newToken, guardianWindowOpen, mayView, entryFor, makeShare,
  requestDeletion, dueForDeletion, dayAdd,
};
