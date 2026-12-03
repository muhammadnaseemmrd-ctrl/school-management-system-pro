// Asking a camera for its own stream address (ONVIF), so a school does not have to look it up.
//
// Most network cameras made since about 2014 answer ONVIF. Two calls are enough: ask for the media profiles, then
// ask for the stream address of the first one. Authentication is the WS-Security username token with a digested
// password, which is what cameras of that era expect.
//
// This is a convenience, not a requirement. If it fails, the school pastes the address by hand, which always works.

const crypto = require('crypto');

const b64 = (b) => Buffer.from(b).toString('base64');

// password digest = base64( sha1( nonce + created + password ) )
function securityHeader(user, pass) {
  if (!user) return '';
  const nonce = crypto.randomBytes(16);
  const created = new Date().toISOString();
  const digest = crypto.createHash('sha1').update(Buffer.concat([nonce, Buffer.from(created, 'utf8'), Buffer.from(pass || '', 'utf8')])).digest();
  return `<s:Header><Security s:mustUnderstand="1" xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">`
    + `<UsernameToken><Username>${esc(user)}</Username>`
    + `<Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${b64(digest)}</Password>`
    + `<Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${b64(nonce)}</Nonce>`
    + `<Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">${created}</Created>`
    + `</UsernameToken></Security></s:Header>`;
}

const esc = (s) => String(s == null ? '' : s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

const envelope = (user, pass, body) => `<?xml version="1.0" encoding="UTF-8"?>`
  + `<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">${securityHeader(user, pass)}<s:Body>${body}</s:Body></s:Envelope>`;

async function soap(url, user, pass, body, timeoutMs = 6000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' },
      body: envelope(user, pass, body),
      signal: ac.signal,
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`the camera answered ${r.status}`);
    return text;
  } finally { clearTimeout(t); }
}

const between = (xml, tag) => {
  const m = new RegExp(`<(?:[a-z0-9]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[a-z0-9]+:)?${tag}>`, 'i').exec(xml);
  return m ? m[1].trim() : '';
};
const allTokens = (xml) => [...xml.matchAll(/token="([^"]+)"/gi)].map((m) => m[1]);

// Returns the RTSP address the camera itself reports, with the username and password put back in.
async function streamUrl({ host, port = 80, user, pass, path = '/onvif/device_service' }) {
  const base = `http://${host}:${port}${path}`;

  const profiles = await soap(base, user, pass, '<GetProfiles xmlns="http://www.onvif.org/ver10/media/wsdl"/>');
  const token = allTokens(profiles)[0];
  if (!token) throw new Error('the camera listed no video profiles');

  const uriXml = await soap(base, user, pass,
    `<GetStreamUri xmlns="http://www.onvif.org/ver10/media/wsdl">`
    + `<StreamSetup xmlns="http://www.onvif.org/ver10/schema"><Stream>RTP-Unicast</Stream>`
    + `<Transport><Protocol>RTSP</Protocol></Transport></StreamSetup>`
    + `<ProfileToken>${esc(token)}</ProfileToken></GetStreamUri>`);

  const uri = between(uriXml, 'Uri');
  if (!/^rtsps?:\/\//i.test(uri)) throw new Error('the camera gave no RTSP address');

  // cameras usually answer without credentials in the address; put them in so ffmpeg can open it
  if (user && !/@/.test(uri)) return uri.replace(/^(rtsps?:\/\/)/i, `$1${encodeURIComponent(user)}:${encodeURIComponent(pass || '')}@`);
  return uri;
}

module.exports = { streamUrl, securityHeader, envelope, between, allTokens, esc };
