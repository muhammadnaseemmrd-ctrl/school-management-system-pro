// What this person may do, right now, and until when (INT-012, INT-015, INT-016).
//
// Three of the navigation requirements turn on the same fact, which nothing in the product could
// answer: what is this account actually allowed to do at this moment? Screens decided it themselves
// from the role, which is wrong twice over — a nurse's permission comes from a grant rather than a
// role, and a grant expires. So a menu kept offering an action for the rest of the session after the
// grant behind it had run out, and the refusal only arrived when the person pressed it.
//
// This answers that question from the same `can()` the API doors use, so a menu cannot offer
// something the server will refuse, and it says when the answer stops being true, so the browser
// knows to ask again rather than guess.

const { CATALOG, can } = require('../utils/permissions');
const PermissionGrant = require('../models/PermissionGrant');
const { sendFailure } = require('../utils/httpError');
const LearningSpace = require('../models/LearningSpace');
const Activity = require('../models/Activity');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');

const oidish = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));

/**
 * GET /api/capabilities — every named permission, and whether this person holds it.
 *
 * `expiresAt` is the moment the answer could change. The browser re-asks then, instead of trusting
 * a menu built when the page loaded.
 */
exports.mine = async (req, res) => {
  try {
    const user = req.user;
    const at = new Date();
    const out = {};
    for (const action of Object.keys(CATALOG)) {
      const r = await can(user, action, { at });
      if (r.allowed) out[action] = { via: r.via, grantId: r.grantId || undefined };
    }

    // When does the earliest live grant run out? That is when a menu built from this goes stale.
    let expiresAt = null;
    if (oidish(user.userId) && user.schoolId) {
      const grants = await PermissionGrant.find({ schoolId: user.schoolId, granteeId: user.userId });
      const live = grants
        .filter((g) => !g.revokedAt && new Date(g.validFrom) <= at && new Date(g.validTo) > at)
        .map((g) => new Date(g.validTo))
        .sort((a, b) => a - b);
      if (live.length) expiresAt = live[0].toISOString();
    }

    res.json({
      role: user.role,
      can: out,
      expiresAt,
      checkedAt: at.toISOString(),
      note: expiresAt
        ? 'One of these comes from a grant that runs out. Ask again then, rather than offering something that will be refused.'
        : 'None of these comes from a grant with an end date.',
    });
  } catch (e) { sendFailure(res, e); }
};

/**
 * GET /api/capabilities/search?q= — one search across the things this person may see (INT-012).
 *
 * The filtering is not a `where` clause bolted on at the end. Each kind of record is reached
 * through the same rule that governs its own screens, so a search can never be a way round a
 * permission: a teacher searching finds their own classes, a learner their own work, and a family
 * nothing belonging to another family's child.
 */
exports.search = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ q, results: [], note: 'Type at least two letters.' });
    const { role, userId, schoolId } = req.user;
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const results = [];

    // Which classes this person may see at all. Everything below is cut to that.
    let classIds = null;              // null means the whole school
    if (role === 'teacher') {
      const t = await Teacher.findById(userId);
      const own = new Set();
      ((t && t.classIds) || []).forEach((c) => own.add(String(c)));
      ((t && t.subjectClassAssignments) || []).forEach((a) => a && a.classId && own.add(String(a.classId)));
      if (t && t.classTeacherOf) own.add(String(t.classTeacherOf));
      classIds = [...own];
    } else if (role === 'student') {
      const s = await Student.findById(userId);
      classIds = s && s.classId ? [String(s.classId)] : [];
    } else if (role === 'parent') {
      const Parent = require('../models/Parent');
      const guardianRights = require('../utils/guardianRights');
      const parent = await Parent.findById(userId);
      const kids = (parent && parent.children) || [];
      const rightsBy = kids.length ? await guardianRights.resolveForParent(schoolId, parent, kids) : new Map();
      const visible = kids.filter((id) => { const r = rightsBy.get(String(id)); return r && r.rights && r.rights.viewInfo; });
      const students = await Student.find({ _id: { $in: visible }, schoolId });
      classIds = students.map((s) => String(s.classId)).filter(Boolean);
      // a family can find their own children by name, and nobody else's
      for (const s of students.filter((s) => rx.test(s.name || ''))) {
        results.push({ kind: 'child', id: s._id, title: s.name, where: `/app/children/${s._id}/learning` });
      }
    } else if (!['admin'].includes(role)) {
      return res.json({ q, results: [], note: 'This kind of account has nothing to search here.' });
    }

    const spaceWhere = { schoolId, state: 'Active' };
    if (classIds) spaceWhere.sourceId = { $in: classIds };
    const spaces = await LearningSpace.find(spaceWhere).limit(100);
    for (const s of spaces.filter((s) => rx.test(s.displayName || ''))) {
      results.push({ kind: 'class', id: s._id, title: s.displayName, where: `/app/learning/spaces/${s._id}/activities` });
    }

    if (spaces.length) {
      const actWhere = { spaceId: { $in: spaces.map((s) => s._id) }, state: 'Listed' };
      if (role === 'student' || role === 'parent') actWhere.visibleToLearners = true;
      const acts = await Activity.find(actWhere).limit(300);
      for (const a of acts.filter((a) => rx.test(a.title || ''))) {
        results.push({ kind: a.kind, id: a._id, title: a.title, where: `/app/learning/spaces/${a.spaceId}/activities` });
      }
    }

    // Staff can find a learner by name; nobody else can search the school's children.
    if (role === 'admin' || role === 'teacher') {
      const sw = { schoolId };
      if (classIds) sw.classId = { $in: classIds };
      const students = await Student.find(sw).limit(300);
      for (const s of students.filter((s) => rx.test(s.name || '') || rx.test(s.admissionNumber || ''))) {
        results.push({ kind: 'learner', id: s._id, title: s.name, where: `/app/children/${s._id}/learning` });
      }
    }

    res.json({
      q,
      results: results.slice(0, 40),
      truncated: results.length > 40,
      note: 'Only things this account may already open are searched. Search is not a way round a permission.',
    });
  } catch (e) { sendFailure(res, e); }
};
