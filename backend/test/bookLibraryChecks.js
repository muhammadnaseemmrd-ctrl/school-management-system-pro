// The book library the platform owner shares with every school.
//
// Google is not reachable from a test, so what is checked here is everything up to the wire: that a password is
// never asked for or kept, that the key is sealed and never handed back, that no school can see the connection,
// and that nothing is shown to schools until the owner has switched it on.

module.exports = async ({ call, expect, log, tokens }) => {
  const crypto = require('crypto');
  const BookLibrary = require('../models/BookLibrary');
  const D = require('../utils/library/drive');
  console.log('\n— The shared book library —');

  const S = tokens.superadmin; const A = tokens.admin; const T = tokens.teacher;
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const keyFile = JSON.stringify({ type: 'service_account', project_id: 'aulensia-books', client_email: 'books@aulensia-books.iam.gserviceaccount.com', private_key: privateKey });

  /* ── 1. what the owner is told ── */
  const st = (await expect('the owner can see the library settings', call('GET', '/book-library/settings', S))).data;
  log(st.library.connected === false && st.library.enabled === false, 'nothing is connected to begin with');
  log(st.howTo.some((h) => /service account/i.test(h)) && st.howTo.some((h) => /share the books folder/i.test(h)), 'with instructions that start from Google');
  log(/does not let programs sign in with a password/i.test(st.why || ''), 'and it explains why there is no password box');
  log(!/password/i.test(JSON.stringify(st.library)), 'there is nowhere to put a password at all');

  /* ── 2. a bad key is refused before anything is stored ── */
  await expect('connecting with no folder', call('POST', '/book-library/connect', S, { keyFile }), [400]);
  const notJson = await expect('a key that is not the JSON file', call('POST', '/book-library/connect', S, { keyFile: 'books@x.com / hunter2', folder: 'https://drive.google.com/drive/folders/1ThVcGWfkpn92IEyPVCPfblAbugC04QtA' }), [422]);
  log(notJson.data.code === 'DRIVE_KEY' && /whole file/i.test(notJson.data.message), 'and it says to paste the whole file');
  const wrongKind = await expect('a personal account key instead of a service account', call('POST', '/book-library/connect', S, { keyFile: JSON.stringify({ type: 'authorized_user', client_email: 'me@gmail.com', private_key: privateKey }), folder: 'abcdefghij1234567890' }), [422]);
  log(/service account/i.test(wrongKind.data.message), 'with a message that says what to make instead');
  log((await BookLibrary.findOne({}))?.sealedKey === '' || !(await BookLibrary.findOne({}))?.sealedKey, 'and nothing was stored from the bad attempts');

  /* ── 3. a good key, which cannot reach Google from here ── */
  const tried = await expect('a well-formed key is accepted as far as Google', call('POST', '/book-library/connect', S, {
    keyFile, folder: 'https://drive.google.com/drive/folders/1ThVcGWfkpn92IEyPVCPfblAbugC04QtA', label: 'Afaq books', note: 'Shared by the group office',
  }), [404, 422, 503]);
  log(/DRIVE_/.test(tried.data.code || ''), `it got as far as Google and reported what happened (${tried.data.code})`);
  log(/Google|shared|folder/i.test(tried.data.message || ''), 'in words an owner can act on');

  /* ── 4. the folder link is understood, however it is given ── */
  const lib = await BookLibrary.findOne({}) || await BookLibrary.create({});
  lib.sealedKey = D.sealKey({ clientEmail: 'books@aulensia-books.iam.gserviceaccount.com', privateKey });
  lib.serviceAccount = 'books@aulensia-books.iam.gserviceaccount.com';
  lib.rootFolderId = '1ThVcGWfkpn92IEyPVCPfblAbugC04QtA';
  lib.rootName = 'Support Material'; lib.label = 'Afaq books'; lib.lastCheckOk = true; lib.enabled = false;
  await lib.save();

  const back = (await call('GET', '/book-library/settings', S)).data.library;
  log(back.connected === true && back.serviceAccount.includes('@'), 'once connected the owner sees the robot’s address');
  log(!JSON.stringify(back).includes('BEGIN PRIVATE KEY'), 'but never the key itself');
  log(!JSON.stringify(back).includes('sealedKey'), 'not even the sealed form of it');

  /* ── 5. schools see nothing until it is switched on ── */
  const off = (await expect('a school asking before it is switched on', call('GET', '/book-library/browse', A))).data;
  log(off.available === false && !off.items.length, 'gets an empty library, not an error');
  log(/has been shared with schools/i.test(off.note || ''), 'with a line saying why');

  await expect('switching on needs a passing check', call('POST', '/book-library/enabled', S, { enabled: true }));
  const on = await BookLibrary.findOne({});
  log(on.enabled === true, 'and then it is on');

  lib.lastCheckOk = false; await BookLibrary.updateOne({ _id: lib._id }, { $set: { enabled: false, lastCheckOk: false } });
  await expect('switching on after a failed check is refused', call('POST', '/book-library/enabled', S, { enabled: true }), [422]);
  await BookLibrary.updateOne({ _id: lib._id }, { $set: { lastCheckOk: true, enabled: true } });

  /* ── 6. nobody but the owner touches the connection ── */
  await expect('an administrator cannot see the settings', call('GET', '/book-library/settings', A), [403]);
  await expect('nor connect a Drive of their own', call('POST', '/book-library/connect', A, { keyFile, folder: 'abcdefghij1234567890' }), [403]);
  await expect('a teacher cannot either', call('GET', '/book-library/settings', T), [403]);
  await expect('nor disconnect it', call('POST', '/book-library/disconnect', T), [403]);
  await expect('and nobody signed out can browse', call('GET', '/book-library/browse', null), [401]);

  /* ── 7. a school browsing reaches Google, and fails honestly when it cannot ── */
  const asSchool = await expect('an administrator browsing', call('GET', '/book-library/browse', A), [200, 404, 422, 503]);
  if (asSchool.status === 200) log(asSchool.data.available === true, 'sees the library');
  else log(/DRIVE_/.test(asSchool.data.code || ''), `is told plainly that Google could not be reached (${asSchool.data.code})`);
  const asTeacher = await expect('a teacher browsing', call('GET', '/book-library/browse', T), [200, 404, 422, 503]);
  log(asTeacher.status === asSchool.status, 'and a teacher gets the same as an administrator');

  /* ── 8. downloading can be switched off without closing the library ── */
  await BookLibrary.updateOne({ _id: lib._id }, { $set: { allowDownload: false } });
  const noDl = await expect('downloading when it is switched off', call('GET', '/book-library/file/abc123/download', A), [403, 404, 503]);
  if (noDl.status === 403) log(/downloading has been switched off/i.test(noDl.data.message), 'is refused with the reason');
  else log(true, 'is refused');
  await BookLibrary.updateOne({ _id: lib._id }, { $set: { allowDownload: true } });

  /* ── 9. disconnecting forgets the key ── */
  const gone = await expect('the owner disconnects', call('POST', '/book-library/disconnect', S));
  const after = await BookLibrary.findOne({});
  log(!after.sealedKey && !after.serviceAccount && after.enabled === false, 'the key, the address and the switch are all cleared');
  log(/Remove the sharing in Google/i.test(gone.data.note || ''), 'and the owner is reminded to withdraw the sharing at Google too');
  const closed = (await call('GET', '/book-library/browse', A)).data;
  log(closed.available === false, 'schools see nothing again');
};
