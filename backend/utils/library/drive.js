// Reaching a Google Drive that the platform owner has shared with Aulensia.
//
// A word on why this is a service account and not an email and a password. Google stopped letting programs sign in
// with a password years ago, so a stored password would simply not work; and a shared password sitting in a SaaS
// database is one leak away from being everybody's problem. A service account is a robot with its own address:
// the owner shares the folder with that address, pastes its key here once, and can take the sharing away from
// Google's own screen at any moment without changing anything in Aulensia.
//
// The key is sealed with the same vault the connectors use, and never leaves the server — not to a school, not to a
// browser. Files are fetched by the server and passed on, so a teacher downloading a book never sees a credential.

const crypto = require('crypto');
const { seal, open } = require('../integrations/vault');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';   // read only: Aulensia can never alter the owner's Drive

const b64u = (b) => Buffer.from(b).toString('base64url');

// Google being unreachable is not a fault in Aulensia, and should never read like one. Any network failure comes
// back as something an owner can act on: check the connection, or try again.
const reach = async (what, fn) => {
  try { return await fn(); }
  catch (e) {
    if (e.code && String(e.code).startsWith('DRIVE_')) throw e;
    const why = e.name === 'TimeoutError' || e.name === 'AbortError' ? 'it did not answer in time' : e.message;
    throw Object.assign(new Error(`Google Drive could not be reached while ${what}: ${why}`), { code: 'DRIVE_UNREACHABLE' });
  }
};

/* ───────────────────────── signing in as the robot ───────────────────────── */

// A service account proves who it is by signing a short assertion with its private key. No password anywhere.
function assertionFor({ clientEmail, privateKey }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  return `${header}.${claim}.${b64u(signer.sign(privateKey))}`;
}

const cache = new Map();   // clientEmail -> { token, until }

async function accessToken(creds) {
  const hit = cache.get(creds.clientEmail);
  if (hit && hit.until > Date.now() + 60000) return hit.token;
  const r = await reach('signing in', () => fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assertionFor(creds) }),
    signal: AbortSignal.timeout(15000),
  }));
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) {
    const why = data.error_description || data.error || `Google answered ${r.status}`;
    throw Object.assign(new Error(`Google would not accept the key: ${why}`), { code: 'DRIVE_AUTH' });
  }
  cache.set(creds.clientEmail, { token: data.access_token, until: Date.now() + (Number(data.expires_in) || 3600) * 1000 });
  return data.access_token;
}

const forget = (clientEmail) => cache.delete(clientEmail);

/* ───────────────────────── reading the key the owner pasted ───────────────────────── */

// Google hands the owner a JSON file. Rather than ask them to pick it apart, take the whole thing.
function readKeyFile(text) {
  let j;
  try { j = typeof text === 'string' ? JSON.parse(text) : text; }
  catch (e) { throw Object.assign(new Error('That is not the JSON key file Google gave you. Paste the whole file, braces and all.'), { code: 'DRIVE_KEY' }); }
  const clientEmail = String(j.client_email || '').trim();
  const privateKey = String(j.private_key || '').replace(/\\n/g, '\n').trim();
  if (!clientEmail || !/@/.test(clientEmail)) throw Object.assign(new Error('That key file has no client_email in it.'), { code: 'DRIVE_KEY' });
  if (!/BEGIN PRIVATE KEY/.test(privateKey)) throw Object.assign(new Error('That key file has no private_key in it.'), { code: 'DRIVE_KEY' });
  if (j.type && j.type !== 'service_account') throw Object.assign(new Error('That is not a service account key. In Google Cloud, make a service account and download its JSON key.'), { code: 'DRIVE_KEY' });
  return { clientEmail, privateKey, projectId: String(j.project_id || '') };
}

const sealKey = (creds) => seal(JSON.stringify({ clientEmail: creds.clientEmail, privateKey: creds.privateKey }));
const openKey = (sealed) => JSON.parse(open(sealed));

/* ───────────────────────── looking at the Drive ───────────────────────── */

const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'files(id,name,mimeType,size,modifiedTime,iconLink,webViewLink,thumbnailLink),nextPageToken';

async function api(creds, path, params = {}) {
  const token = await accessToken(creds);
  const url = new URL(DRIVE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const r = await reach('reading the folder', () => fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) }));
  if (r.status === 404) throw Object.assign(new Error('That folder or file is not there, or it has not been shared with the service account.'), { code: 'DRIVE_NOT_SHARED' });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw Object.assign(new Error(`Google answered ${r.status}: ${d.error?.message || 'no reason given'}`), { code: 'DRIVE_API' });
  }
  return r.json();
}

// One folder's contents, folders first, in the order a person would expect.
async function list(creds, folderId, { pageToken = null, search = '' } = {}) {
  const q = [`'${String(folderId).replace(/'/g, "\\'")}' in parents`, 'trashed = false'];
  if (search) q.push(`name contains '${String(search).replace(/'/g, "\\'").slice(0, 60)}'`);
  const out = await api(creds, '/files', {
    q: q.join(' and '),
    fields: FIELDS,
    orderBy: 'folder,name_natural',
    pageSize: 200,
    pageToken: pageToken || undefined,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return {
    items: (out.files || []).map((f) => ({
      id: f.id,
      name: f.name,
      folder: f.mimeType === FOLDER,
      mimeType: f.mimeType,
      size: Number(f.size) || 0,
      modifiedAt: f.modifiedTime || null,
      // a preview a browser can show in a frame, without the file passing through us
      previewUrl: f.mimeType === FOLDER ? '' : `https://drive.google.com/file/d/${f.id}/preview`,
      thumbnail: f.thumbnailLink || '',
    })),
    nextPageToken: out.nextPageToken || null,
  };
}

const meta = async (creds, fileId) => api(creds, `/files/${encodeURIComponent(fileId)}`, { fields: 'id,name,mimeType,size,parents,modifiedTime', supportsAllDrives: true });

// The bytes, fetched by the server. The browser never sees the credential.
async function download(creds, fileId) {
  const token = await accessToken(creds);
  const r = await reach('fetching the file', () => fetch(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(60000),
  }));
  if (!r.ok) throw Object.assign(new Error(`That file could not be fetched (${r.status}).`), { code: 'DRIVE_DOWNLOAD' });
  return r;
}

// Is the whole arrangement actually working? Checks the key, the sharing and the folder in one go.
async function check(creds, rootId) {
  const root = await meta(creds, rootId);
  const peek = await list(creds, rootId);
  return {
    ok: true,
    rootName: root.name,
    folders: peek.items.filter((i) => i.folder).length,
    files: peek.items.filter((i) => !i.folder).length,
    serviceAccount: creds.clientEmail,
  };
}

module.exports = { readKeyFile, sealKey, openKey, list, meta, download, check, accessToken, forget, FOLDER };
