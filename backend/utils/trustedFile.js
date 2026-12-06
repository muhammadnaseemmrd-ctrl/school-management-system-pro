// Is this URL one of ours?
//
// Anywhere the browser hands back a file URL after uploading — a payment screenshot, a book's PDF —
// the server is being told where a file lives by the client, which means it can be told anything.
// Storing an arbitrary address would let one school point a record at any page on the internet, and
// every teacher who opened it would be sent there. So only the two places this platform actually
// puts uploads are accepted: its own stored-file route, and the Cloudinary bucket it uploads to.
const trustedFile = (url) => {
  if (typeof url !== 'string' || !url) return false;
  if (/^\/api\/files\/stored\/[a-f0-9]{24}\/[a-f0-9]+$/.test(url)) return true;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return u.pathname.startsWith('/api/files/stored/') || u.hostname === 'res.cloudinary.com';
  } catch { return false; }
};

module.exports = { trustedFile };
