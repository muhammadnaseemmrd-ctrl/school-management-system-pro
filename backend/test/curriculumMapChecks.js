// Standards frameworks, outcomes and the maps between them (M03).
//
// Two things here are worth holding down. The first is authorship: a school may not edit a
// framework somebody else published, and may not edit its own once it is published, because every
// lesson and question tagged against version 1 has to keep meaning version 1. The second is the
// measurable verb — an outcome written "understand fractions" cannot be assessed, and the suite
// proves the product says so without refusing to save it, since refusing would only push the bad
// verb into the statement where nothing can see it.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const S = tokens.student;
  const CurFramework = mongoose.model('CurFramework');
  const CurOutcome = mongoose.model('CurOutcome');
  const School = mongoose.model('School');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));

  log(true, '--- writing a framework ---');

  const meta = await expect('the vocabulary', call('GET', '/curriculum-map/meta', A));
  log(Object.keys(meta.data.bloom || {}).length === 6, 'the six Bloom levels come back with their verbs');
  log((meta.data.unmeasurable || []).includes('understand'), 'and the verbs that cannot be assessed are named');

  const noCode = await call('POST', '/curriculum-map/frameworks', A, { title: 'Our English scheme' });
  log(noCode.status === 400, 'a framework without a code is refused');

  const made = await expect('an administrator writes the school its own scheme',
    call('POST', '/curriculum-map/frameworks', A, {
      code: 'OWN-ENG', title: 'Our English scheme of work', origin: 'School',
      grades: ['6', '7'], subjects: ['English'], levelNames: ['Strand', 'Outcome'],
    }));
  const fwId = made.data._id;
  log(made.data.state === 'Draft', 'it starts as a draft');

  const dup = await call('POST', '/curriculum-map/frameworks', A, { code: 'OWN-ENG', title: 'Again', origin: 'School' });
  log(dup.status === 409 || dup.status === 400, 'the same code and version cannot be used twice');

  const asTeacher = await call('POST', '/curriculum-map/frameworks', T, { code: 'T-OWN', title: 'Mine', origin: 'School' });
  log(asTeacher.status === 403, 'a teacher cannot write a framework, because it decides what everyone tags to');
  const asStudent = await call('GET', '/curriculum-map/frameworks', S);
  log(asStudent.status === 403, 'and a learner has no business in it at all');

  log(true, '--- outcomes, and the verb that cannot be assessed ---');

  const strand = await expect('a strand', call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A,
    { code: '1', statement: 'Reading', kind: 'Strand' }));
  const strandId = strand.data.outcome._id;

  const good = await expect('an outcome under it', call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A,
    { code: '1.1', statement: 'Students will be able to summarise a paragraph in their own words', parentId: strandId }));
  log(good.data.outcome.verb === 'summarise', 'the verb is read out of the statement, past "students will be able to"');
  log(good.data.outcome.bloom === 'understand', 'and placed at its Bloom level');
  log(good.data.outcome.measurable === true, 'it can be assessed');
  log(good.data.outcome.depth === 1 && (good.data.outcome.path || []).length === 1, 'it sits one level down, with its ancestor recorded');
  log(!good.data.note, 'nothing is said, because there is nothing wrong with it');

  const vague = await expect('an outcome written the way they usually are',
    call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A,
      { code: '1.2', statement: 'Students will understand metaphor', parentId: strandId }));
  log(vague.data.outcome.measurable === false, 'an outcome that says "understand" is marked as one that cannot be assessed');
  log(/cannot be observed/i.test(vague.data.note || ''), 'and the reply says so in words');
  log(!!vague.data.outcome._id, 'but it is still saved, because refusing it would only hide the bad verb in the statement');

  const aware = await expect('and the two-word version',
    call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A,
      { code: '1.3', statement: 'Students will be aware of rhyme', parentId: strandId }));
  log(aware.data.outcome.measurable === false, '"be aware" is caught too, though it is two words');

  const nested = await call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A,
    { code: 'X', statement: 'Describe something', parentId: good.data.outcome._id });
  log(nested.status === 201 && nested.data.outcome.depth === 2, 'the tree goes as deep as a framework needs');

  log(true, '--- publishing freezes it ---');

  const pub = await expect('the scheme is published', call('POST', `/curriculum-map/frameworks/${fwId}/publish`, A));
  log(pub.data.framework.state === 'Published', 'it is published');
  log(pub.data.outcomes >= 4, 'with its outcomes counted');

  const frozen = await call('PATCH', `/curriculum-map/frameworks/${fwId}`, A, { title: 'Renamed' });
  log(frozen.status === 403 && /frozen|published/i.test(frozen.data.message || ''), 'a published framework cannot be edited, and says why');
  const frozenOutcome = await call('POST', `/curriculum-map/frameworks/${fwId}/outcomes`, A, { code: '9', statement: 'List the vowels' });
  log(frozenOutcome.status === 403, 'nor can an outcome be added to it');
  const editExisting = await call('PATCH', `/curriculum-map/outcomes/${good.data.outcome._id}`, A, { statement: 'Changed' });
  log(editExisting.status === 403, 'nor can one of its outcomes be reworded');

  const emptyFw = await expect('an empty framework', call('POST', '/curriculum-map/frameworks', A, { code: 'EMPTY', title: 'Nothing in it', origin: 'School' }));
  const emptyPub = await call('POST', `/curriculum-map/frameworks/${emptyFw.data._id}/publish`, A);
  log(emptyPub.status === 400, 'a framework with no outcomes in it cannot be published');

  log(true, '--- a new version, so last year keeps its meaning ---');

  const rev = await expect('version 2', call('POST', `/curriculum-map/frameworks/${fwId}/revise`, A, { version: '2' }));
  const v2 = rev.data.framework._id;
  log(rev.data.framework.state === 'Draft' && rev.data.framework.version === '2', 'the new version starts as a draft');
  log(sid(rev.data.framework.supersedes) === sid(fwId), 'and records which version it replaces');
  log(rev.data.outcomes === pub.data.outcomes, 'every outcome was copied across');

  const v1Outcomes = await CurOutcome.find({ frameworkId: fwId });
  const v2Outcomes = await CurOutcome.find({ frameworkId: v2 });
  const v1Ids = new Set(v1Outcomes.map((o) => sid(o._id)));
  log(v2Outcomes.every((o) => !v1Ids.has(sid(o._id))), 'the copies are new records, so tagging done against version 1 still points at version 1');
  log(v2Outcomes.every((o) => (o.path || []).every((p) => !v1Ids.has(sid(p)))), 'and their ancestors were remapped, not left pointing into the old version');
  const sameVersion = await call('POST', `/curriculum-map/frameworks/${fwId}/revise`, A, { version: '2' });
  log(sameVersion.status === 400 || sameVersion.status === 409, 'the same version number cannot be made twice');

  log(true, '--- a framework somebody else published ---');

  const shared = await CurFramework.create({
    schoolId: null, code: 'SNC-TEST', title: 'National scheme (test)', origin: 'National',
    publisher: 'Federal Ministry', state: 'Published', version: '1',
  });
  const sharedOutcome = await CurOutcome.create({
    schoolId: null, frameworkId: shared._id, code: 'N-1',
    statement: 'Students will be able to identify the parts of a plant', verb: 'identify', measurable: true,
  });

  const seen = await expect('the shared pack is listed', call('GET', '/curriculum-map/frameworks', A));
  const sharedRow = (seen.data || []).find((f) => sid(f._id) === sid(shared._id));
  log(!!sharedRow && sharedRow.shared === true, 'a pack with no school is readable by this school and marked as shared');
  log(sharedRow && sharedRow.mayEdit === false, 'and marked as one this school may not edit');

  const tryEdit = await call('PATCH', `/curriculum-map/frameworks/${shared._id}`, A, { title: 'Our version of the national scheme' });
  log(tryEdit.status === 403, 'editing it is refused');
  log(/Federal Ministry/.test(tryEdit.data.message || '') && /copy|own/i.test(tryEdit.data.message || ''),
    'and the refusal names the publisher and says what to do instead');

  const copied = await expect('so the school takes a copy', call('POST', `/curriculum-map/frameworks/${shared._id}/revise`, A, { version: '1-local' }));
  log(sid(copied.data.framework.schoolId) === sid(school._id), 'the copy belongs to the school, which may edit it');

  log(true, '--- maps between outcomes ---');

  const ownOutcome = v2Outcomes.find((o) => o.code === '1.1');
  const link = await expect('the school maps its own outcome to the national one',
    call('POST', '/curriculum-map/links', A, {
      fromOutcomeId: ownOutcome._id, toOutcomeId: sharedOutcome._id, relation: 'equivalent', strength: 'partial',
    }));
  log(link.data.strength === 'partial', 'the link records how close it is, because a crosswalk rarely is exact');

  const same = await call('POST', '/curriculum-map/links', A, { fromOutcomeId: ownOutcome._id, toOutcomeId: ownOutcome._id });
  log(same.status === 400, 'an outcome cannot be mapped to itself');
  const twice = await call('POST', '/curriculum-map/links', A, {
    fromOutcomeId: ownOutcome._id, toOutcomeId: sharedOutcome._id, relation: 'equivalent',
  });
  log(twice.status === 409 || twice.status === 400, 'and the same pair cannot be mapped twice under one relation');

  const cross = await expect('the crosswalk against the national scheme',
    call('GET', `/curriculum-map/frameworks/${v2}/crosswalk?against=${shared._id}`, A));
  log(cross.data.outcomes === 1, 'it walks every outcome of the framework being compared against');
  log((cross.data.partialOnly || []).length === 1, 'and shows the one that is only partially mapped as partial');
  log((cross.data.unmapped || []).length === 0, 'with nothing left unmapped');

  log(true, '--- prerequisites that cannot be scheduled ---');

  const a2 = v2Outcomes.find((o) => o.code === '1.2');
  const b2 = v2Outcomes.find((o) => o.code === '1.3');
  await expect('one outcome requires another', call('POST', '/curriculum-map/links', A,
    { fromOutcomeId: a2._id, toOutcomeId: b2._id, relation: 'requires' }));
  const loop = await call('POST', '/curriculum-map/links', A,
    { fromOutcomeId: b2._id, toOutcomeId: a2._id, relation: 'requires' });
  log(loop.status === 400 && /loop/i.test(loop.data.message || ''),
    'a prerequisite that closes a loop is refused, because no teaching order could satisfy it');

  const graph = await expect('the prerequisite graph', call('GET', `/curriculum-map/frameworks/${v2}/prerequisites`, A));
  log((graph.data.cycles || []).length === 0, 'so the graph has no loops in it');
  log((graph.data.order || []).length > 0, 'and a teaching order can be worked out');

  const across = await call('POST', '/curriculum-map/links', A,
    { fromOutcomeId: a2._id, toOutcomeId: sharedOutcome._id, relation: 'requires' });
  log(across.status === 400, 'a prerequisite across two frameworks is refused, because it would mean nothing');

  log(true, '--- the reports it exists for ---');

  const audit = await expect('the audit', call('GET', `/curriculum-map/frameworks/${v2}/audit`, A));
  log(typeof audit.data.notPlanned === 'number', 'it counts the outcomes nothing is planned against');
  log((audit.data.cannotBeAssessed || []).length === 2, 'and lists the two outcomes written with a verb nobody can observe');
  log(Array.isArray(audit.data.prerequisiteLoops), 'with any prerequisite loops named');

  const cov = await expect('coverage', call('GET', `/curriculum-map/frameworks/${v2}/coverage`, A));
  log(cov.data.outcomes > 0 && Array.isArray(cov.data.gaps), 'coverage walks the leaves of the tree');
  log(cov.data.gaps.length === cov.data.outcomes, 'and with no lessons tagged yet, every one of them is a gap');

  const badPacing = await call('GET', '/curriculum-map/pacing', A);
  log(badPacing.status === 400, 'pacing without a class is refused rather than guessed');
};
