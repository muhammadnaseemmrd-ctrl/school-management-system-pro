// Who a design is made out to.
//
// Most document families answer this on their own: an ID card is a student's, a staff badge is a
// member of staff's. Two do not — a certificate and an official letter are written to either, and
// the school decides which when it draws the design. The design says so by the fields it uses:
// one that prints {{student.name}} is a student's, one that prints {{staff.name}} is staff's.
//
// This lived inside the documents popup, where it decided which designs to offer a person. The
// issue desk had no copy of it, so it fell back to the family's default and offered the student
// list for a staff certificate — a teacher's award with a pupil's name ready to be printed on it.
const F = require('./fields');

const fieldsOfLayout = (layout) => {
  const out = new Set();
  for (const side of (layout && Array.isArray(layout.sides) ? layout.sides : [])) {
    for (const l of (Array.isArray(side.layers) ? side.layers : [])) {
      for (const k of [...F.fieldsIn(l.text), ...F.fieldsIn(l.textUr), ...(l.field ? [l.field] : []), ...(l.value ? F.fieldsIn(l.value) : [])]) {
        if (k.startsWith('student.')) out.add('student');
        if (k.startsWith('staff.')) out.add('teacher');
      }
    }
  }
  return out;
};

// The kind of person this design is for, or '' when it names nobody in particular and the school
// has to say. A family with only one possible subject always answers for itself.
const subjectTypeOf = (family, layout) => {
  const allowed = F.subjectsOf(family);
  if (allowed.length <= 1) return allowed[0] || '';
  const used = fieldsOfLayout(layout);
  const named = allowed.filter((a) => used.has(a));
  return named.length === 1 ? named[0] : '';
};

// Can this design be filled in for this kind of person at all?
const suitsPerson = (family, layout, kind) => {
  if (!F.mayIssueTo(family, kind)) return false;
  const only = subjectTypeOf(family, layout);
  return !only || only === kind;
};

module.exports = { fieldsOfLayout, subjectTypeOf, suitsPerson };
