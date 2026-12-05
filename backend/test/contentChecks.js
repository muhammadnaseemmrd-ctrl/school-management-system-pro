// The content library and the terms each item may be used under (M03).
//
// This product already holds a publisher's copyrighted series, so the suite is written around the
// question that actually matters: who gets handed the bytes. The licence gate is checked on the
// list, on the item, and on the download separately, because a rule enforced in two of the three
// is not a rule — and the list is checked for whether it leaks the link of a refused item, since
// a flag in a response body is something a client can ignore.
const mongoose = require('../lib/pgdoc');

module.exports = async ({ call, expect, log, tokens }) => {
  const A = tokens.admin; const T = tokens.teacher; const S = tokens.student; const P = tokens.parent;
  const ContentItem = mongoose.model('ContentItem');
  const StoredFile = mongoose.model('StoredFile');
  const School = mongoose.model('School');
  const school = await School.findOne({ code: 'DEMO01' });
  const sid = (v) => (v == null ? '' : String(v));

  const add = (as, body) => call('POST', '/content', as, body);
  const baseline = { source: 'text', body: 'A worked example.', licence: 'owned', usableBy: 'school' };

  log(true, '--- adding something, and the terms it comes with ---');

  const meta = await expect('the vocabulary', call('GET', '/content/meta', A));
  log((meta.data.licences || []).includes('unknown'), 'the licence list includes the honest default');
  log(/judgement/i.test(meta.data.licenceHelp?.['fair-use'] || ''),
    'and fair use is described as a judgement the school is making, not a fact');

  const noTitle = await add(A, { ...baseline, title: '' });
  log(noTitle.status === 400, 'an item with no title is refused');
  const noWhere = await add(A, { title: 'Nowhere', source: 'file' });
  log(noWhere.status === 400, 'and one that says it is a file without naming the file');

  const owned = await expect('a worked example the school wrote', add(A, { ...baseline, title: 'Fractions worked example', mayDownload: true }));
  const ownedId = owned.data.item._id;
  log(owned.data.item.licence === 'owned', 'it is recorded as the school’s own');
  log(!owned.data.note, 'and nothing needs saying about it');

  const vague = await expect('something scanned with no terms recorded', add(A, { title: 'Scanned worksheet', source: 'text', body: 'x' }));
  const vagueId = vague.data.item._id;
  log(vague.data.item.licence === 'unknown', 'an item added without terms is marked unknown rather than assumed to be fine');
  log(/not shown to anyone|nobody is shown/i.test(vague.data.note || ''),
    'and the reply says plainly that nobody will be shown it until somebody records the terms');

  const publishVague = await call('PATCH', `/content/${vagueId}`, A, { state: 'Published' });
  log(publishVague.status === 400 && /before publishing/i.test(publishVague.data.message || ''),
    'it cannot be published while its terms are unknown');

  log(true, '--- who is shown what ---');

  const forStaff = await expect('a staff-only item', add(A, { ...baseline, title: 'Staff moderation notes', usableBy: 'school', state: 'Published' }));
  await call('PATCH', `/content/${forStaff.data.item._id}`, A, { state: 'Published' });
  const forLearners = await expect('an item published to learners', add(A, { ...baseline, title: 'Revision sheet', usableBy: 'learners' }));
  await call('PATCH', `/content/${forLearners.data.item._id}`, A, { state: 'Published' });
  const forFamilies = await expect('an item published to families', add(A, { ...baseline, title: 'Reading at home', usableBy: 'families' }));
  await call('PATCH', `/content/${forFamilies.data.item._id}`, A, { state: 'Published' });

  const titlesFor = async (who) => {
    const r = await call('GET', '/content', who);
    return ((r.data && r.data.items) || []).map((i) => i.title);
  };
  const teacherSees = await titlesFor(T);
  const studentSees = await titlesFor(S);
  const parentSees = await titlesFor(P);

  log(teacherSees.includes('Staff moderation notes'), 'a teacher sees staff material');
  log(!studentSees.includes('Staff moderation notes'), 'a learner does not');
  log(!parentSees.includes('Staff moderation notes'), 'nor does a family');
  log(studentSees.includes('Revision sheet'), 'a learner sees what was published to learners');
  log(!parentSees.includes('Revision sheet'), 'a family does not see learner-only material');
  log(parentSees.includes('Reading at home'), 'a family sees what was published to families');
  log(teacherSees.includes('Revision sheet') && teacherSees.includes('Reading at home'),
    'and a teacher sees both, because staff should know what learners and families are shown');

  log(true, '--- an item whose terms nobody recorded ---');

  await call('PATCH', `/content/${vagueId}`, A, { usableBy: 'learners' });
  const studentAfter = await titlesFor(S);
  log(!studentAfter.includes('Scanned worksheet'),
    'publishing an unknown-licence item to learners still does not show it to them');
  const teacherAfter = await titlesFor(T);
  log(!teacherAfter.includes('Scanned worksheet'), 'nor to a teacher');
  const adminAfter = await titlesFor(A);
  log(adminAfter.includes('Scanned worksheet'), 'an administrator sees it, because somebody has to be able to audit the shelf');

  const studentGet = await call('GET', `/content/${vagueId}`, S);
  log(studentGet.status === 403, 'asking for it directly is refused');
  log(/not been published/i.test(studentGet.data.message || ''), 'and the refusal says why rather than showing a locked icon');

  // The case that cannot be reached by publishing, because publishing is refused: an item that
  // was published under a licence somebody later found to be wrong. It has to stop being shown
  // the moment the terms go back to unknown, not at the next publish.
  const wasFine = await expect('an item published under a licence',
    add(A, { ...baseline, title: 'Thought to be ours', licence: 'owned', usableBy: 'learners' }));
  await call('PATCH', `/content/${wasFine.data.item._id}`, A, { state: 'Published' });
  log((await titlesFor(S)).includes('Thought to be ours'), 'a learner is shown it');
  await expect('somebody finds out it is not ours after all',
    call('PATCH', `/content/${wasFine.data.item._id}`, A, { licence: 'unknown' }));
  log(!(await titlesFor(S)).includes('Thought to be ours'),
    'it stops being shown at once, while still published, rather than at the next publish');
  const nowRefused = await call('GET', `/content/${wasFine.data.item._id}`, S);
  log(nowRefused.status === 403 && /nobody has recorded/i.test(nowRefused.data.message || ''),
    'and the refusal names the reason');

  log(true, '--- a link is not handed over with a refused item ---');

  const linked = await expect('an external link, staff only',
    add(A, { title: 'A publisher PDF', source: 'link', url: 'https://example.org/secret.pdf', licence: 'licensed', usableBy: 'school', mayDownload: true }));
  await call('PATCH', `/content/${linked.data.item._id}`, A, { state: 'Published' });
  const teacherList = await call('GET', '/content', T);
  const teacherRow = (teacherList.data.items || []).find((i) => i.title === 'A publisher PDF');
  log(teacherRow && teacherRow.url === 'https://example.org/secret.pdf', 'a teacher, who may see it, is given the link');
  const studentList = await call('GET', '/content', S);
  log(!(studentList.data.items || []).some((i) => i.title === 'A publisher PDF'), 'a learner does not see the item at all');
  const hidden = studentList.data.hidden;
  log(typeof hidden === 'number' && hidden > 0, 'they are told how many items are hidden from them, as a count');
  log(!JSON.stringify(studentList.data).includes('secret.pdf'), 'and the link itself is nowhere in what they are sent');

  log(true, '--- a licence that runs out ---');

  const SD = require('../utils/schoolDay');
  const today = await SD.today(school._id);
  const yesterday = new Date(new Date(`${today}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  const soon = new Date(new Date(`${today}T00:00:00Z`).getTime() + 10 * 86400000).toISOString().slice(0, 10);

  const lapsed = await expect('a licensed book whose term has ended',
    add(A, { ...baseline, title: 'Last year’s licensed reader', licence: 'licensed', expiresOn: yesterday, mayDownload: true, usableBy: 'learners' }));
  await call('PATCH', `/content/${lapsed.data.item._id}`, A, { state: 'Published' });
  const ending = await expect('one that ends shortly',
    add(A, { ...baseline, title: 'Licensed reader, ending soon', licence: 'licensed', expiresOn: soon, mayDownload: true, usableBy: 'learners' }));
  await call('PATCH', `/content/${ending.data.item._id}`, A, { state: 'Published' });

  const afterLapse = await titlesFor(S);
  log(!afterLapse.includes('Last year’s licensed reader'), 'a learner is not shown material whose licence has ended');
  log(afterLapse.includes('Licensed reader, ending soon'), 'but is shown one that is still in term');

  const dl = await call('GET', `/content/${lapsed.data.item._id}/download`, T);
  log(dl.status === 403 && /licence for this ended/i.test(dl.data.message || ''),
    'and downloading it is refused with the date the licence ended');

  const review = await expect('the licence review', call('GET', '/content/licence-review', A));
  log((review.data.gone || []).some((i) => i.title === 'Last year’s licensed reader'), 'the review lists what has already lapsed');
  log((review.data.soon || []).some((i) => i.title === 'Licensed reader, ending soon'), 'and what is about to');
  log((review.data.unknown || []).some((i) => i.title === 'Scanned worksheet'), 'and everything whose terms were never recorded');

  const reclaim = await expect('the lapsed material is reclaimed', call('POST', '/content/reclaim', A));
  log(reclaim.data.withdrawn >= 1, 'the sweep withdraws it');
  const after = await ContentItem.findById(lapsed.data.item._id);
  log(after.state === 'Withdrawn' && /licence ended/i.test(after.withdrawnReason || ''),
    'it is withdrawn with the reason, and not deleted, so the school can see what it has lost');

  log(true, '--- reading is not keeping ---');

  const readOnly = await expect('an item that may be read but not kept',
    add(A, { ...baseline, title: 'Read on screen only', licence: 'permission', licenceNote: 'The author agreed by email on 1 March.', mayDownload: false, usableBy: 'learners' }));
  await call('PATCH', `/content/${readOnly.data.item._id}`, A, { state: 'Published' });
  const view = await expect('a learner may open it', call('GET', `/content/${readOnly.data.item._id}`, S));
  log(view.data.item.mayDownload === false, 'the item says it may not be downloaded');
  const keep = await call('GET', `/content/${readOnly.data.item._id}/download`, S);
  log(keep.status === 403 && /not downloaded|not kept/i.test(keep.data.message || ''), 'and the attempt to keep it is refused');

  log(true, '--- the credit line travels with it ---');

  const cc = await expect('something under a Creative Commons licence',
    add(A, { ...baseline, title: 'Open diagram', licence: 'cc-by', attribution: 'Wikimedia Commons', usableBy: 'learners', mayDownload: true }));
  await call('PATCH', `/content/${cc.data.item._id}`, A, { state: 'Published' });
  const ccSeen = await expect('a learner opens it', call('GET', `/content/${cc.data.item._id}`, S));
  log(ccSeen.data.item.credit === 'Wikimedia Commons · CC BY',
    'the credit that must be shown comes back with the item rather than sitting in a field nobody reads');

  log(true, '--- what is missing for somebody who cannot see or hear it ---');

  const file = await StoredFile.create({
    schoolId: school._id, key: `test-video-${Date.now()}`, originalName: 'lesson.mp4',
    mimeType: 'video/mp4', size: 1024, data: Buffer.from('not really a video'),
  });
  const video = await expect('a video with no captions',
    add(A, { title: 'Photosynthesis explained', source: 'file', storedFileId: file._id, licence: 'owned', usableBy: 'learners' }));
  log((video.data.missingForAccess || []).includes('captions'), 'adding a video with no captions says captions are missing');
  log((video.data.missingForAccess || []).includes('a transcript'), 'and a transcript');

  const img = await StoredFile.create({
    schoolId: school._id, key: `test-img-${Date.now()}`, originalName: 'diagram.png',
    mimeType: 'image/png', size: 64, data: Buffer.from('png'),
  });
  const image = await expect('an image with no alt text',
    add(A, { title: 'Plant cell diagram', source: 'file', storedFileId: img._id, licence: 'owned', usableBy: 'learners' }));
  log((image.data.missingForAccess || []).join() === 'alt text', 'an image is asked for alt text and not for captions');

  const queue = await expect('the repair queue', call('GET', '/content/accessibility-queue', A));
  log(queue.data.total >= 2, 'both are waiting in it');
  const vq = (queue.data.items || []).find((i) => i.title === 'Photosynthesis explained');
  log(vq && vq.missing.includes('captions'), 'and each row says what it is missing');

  await expect('the captions are written', call('PATCH', `/content/${video.data.item._id}`, A,
    { captionsText: 'WEBVTT\n\n00:00.000 --> 00:02.000\nPlants make their own food.', transcript: 'Plants make their own food.' }));
  const queue2 = await call('GET', '/content/accessibility-queue', A);
  log(!(queue2.data.items || []).some((i) => i.title === 'Photosynthesis explained'), 'and it leaves the queue once they are');

  log(true, '--- a new version does not change what a lesson pointed at ---');

  const v1 = await ContentItem.findById(ownedId);
  const rev = await expect('the worked example is revised', call('POST', `/content/${ownedId}/revise`, A, { body: 'A clearer worked example.' }));
  log(rev.data.version === 2, 'the new one is version 2');
  log(sid(rev.data.supersedes) === sid(ownedId), 'and records which one it replaces');
  const old = await ContentItem.findById(ownedId);
  log(old.current === false && old.state === v1.state, 'the old version stops being current and is not deleted');
  const oldStill = await call('GET', `/content/${ownedId}`, A);
  log(oldStill.status === 200, 'so a lesson pointing at version 1 still finds version 1');
  const chain = (oldStill.data.versions || []).map((v) => v.version);
  log(chain.join(',') === '1,2', 'and the chain shows both');
  const reviseOld = await call('POST', `/content/${ownedId}/revise`, A, { body: 'x' });
  log(reviseOld.status === 400, 'an old version cannot be revised; the current one is');

  log(true, '--- searching does not reveal what is hidden ---');

  await expect('a staff-only item with a distinctive word',
    add(A, { ...baseline, title: 'Moderation xylophone notes', usableBy: 'school' })).then(async (r) => {
    await call('PATCH', `/content/${r.data.item._id}`, A, { state: 'Published' });
  });
  const found = await call('GET', '/content?q=xylophone', T);
  log((found.data.items || []).length === 1, 'a teacher searching for the word finds it');
  const notFound = await call('GET', '/content?q=xylophone', S);
  log((notFound.data.items || []).length === 0,
    'a learner searching the same word finds nothing, so search cannot be used to discover staff material');
};
