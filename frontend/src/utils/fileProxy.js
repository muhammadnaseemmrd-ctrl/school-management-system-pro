/**
 * fileProxy.js
 * 
 * Converts any stored file URL (Cloudinary, local, etc.) into a
 * backend proxy URL so the actual storage provider is never revealed
 * to the end user.
 */

const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

/**
 * Returns the URL that should be used in <a href> / <img src> / window.open()
 * instead of the raw Cloudinary link.
 */
export function proxyFileUrl(rawUrl) {
  if (!rawUrl) return '';
  // Already a proxy URL – return as-is to avoid double-wrapping
  if (rawUrl.includes('/api/files/view')) return rawUrl;
  // Files stored in our own database are already served by this app
  if (rawUrl.includes('/api/files/stored/')) return rawUrl;
  return `${API_BASE}/files/view?url=${encodeURIComponent(rawUrl)}`;
}

/**
 * Opens a file in a new browser tab through the proxy.
 * Includes the auth token in the URL as a query param so the backend
 * can authenticate without needing the Authorization header on navigation.
 * (The backend middleware already reads req.query.token as fallback.)
 */
export function openProxiedFile(rawUrl) {
  if (!rawUrl) return;
  if (rawUrl.includes('/api/files/stored/')) { window.open(rawUrl, '_blank', 'noopener,noreferrer'); return; }
  const token = localStorage.getItem('accessToken') || '';
  const proxied = `${API_BASE}/files/view?url=${encodeURIComponent(rawUrl)}&token=${encodeURIComponent(token)}`;
  window.open(proxied, '_blank', 'noopener,noreferrer');
}

/**
 * The same address, but asking the browser to save the file instead of showing it.
 *
 * Looking at a document and keeping a copy of it are different jobs: a parent wants to read the
 * homework sheet on their phone, the office wants the PDF on disk to print. Screens offered one or
 * the other, never both — so a file you could open was one you could not keep, and a file you
 * could download was one you had to download before you could see what it was.
 */
export function downloadProxiedFile(rawUrl, fileName) {
  if (!rawUrl) return;
  const base = rawUrl.includes('/api/files/stored/')
    ? rawUrl
    : `${API_BASE}/files/view?url=${encodeURIComponent(rawUrl)}&token=${encodeURIComponent(localStorage.getItem('accessToken') || '')}`;
  const a = document.createElement('a');
  a.href = `${base}${base.includes('?') ? '&' : '?'}download=1`;
  // The server decides the name when it can; this is the fallback the browser uses otherwise.
  if (fileName) a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** The file's own name, taken off the end of its address, for a link's text. */
export function fileNameOf(rawUrl, fallback = 'file') {
  try {
    const path = decodeURIComponent(String(rawUrl).split('?')[0]);
    const last = path.split('/').filter(Boolean).pop() || '';
    return last && /\.[a-z0-9]{2,5}$/i.test(last) ? last : fallback;
  } catch { return fallback; }
}
