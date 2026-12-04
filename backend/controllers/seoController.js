// What a crawler is told, and what a shared link looks like (M09).
//
// Three things were missing and each had the same consequence: every address looked identical from
// outside. No robots file, so nothing said which parts of the site are a school's private records.
// No sitemap, so nothing said which pages are meant to be read. One title and one description for
// the whole application, so a link to the fees page and a link to a parent's dashboard shared the
// same words.
//
// Everything served here is built from utils/seo/pages.js, so what a page claims and what the
// sitemap lists cannot drift apart. Nothing is generated from a school's data: a public page never
// names a learner, a family or a document.

const fs = require('fs');
const path = require('path');
const { SITE_NAME, PUBLIC_PAGES, PRIVATE_PREFIXES, byPath, isPrivate } = require('../utils/seo/pages');

/** The address this deployment answers on. Falls back to the request's own host. */
const originOf = (req) => {
  const configured = process.env.PUBLIC_BASE_URL;
  if (configured) return configured.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  return `${proto}://${req.headers.host}`;
};

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** GET /robots.txt */
exports.robots = (req, res) => {
  const origin = originOf(req);
  const lines = [
    '# Aulensia. The pages below are meant to be read. Everything else is a school’s own records.',
    'User-agent: *',
    ...PRIVATE_PREFIXES.map((p) => `Disallow: ${p}/`),
    'Allow: /$',
    ...PUBLIC_PAGES.filter((p) => p.path !== '/').map((p) => `Allow: ${p.path}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
  ];
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(lines.join('\n'));
};

/** GET /sitemap.xml — only the pages that are genuinely public. */
exports.sitemap = (req, res) => {
  const origin = originOf(req);
  const today = new Date().toISOString().slice(0, 10);
  const urls = PUBLIC_PAGES.map((p) => [
    '  <url>',
    `    <loc>${esc(origin + p.path)}</loc>`,
    `    <lastmod>${today}</lastmod>`,
    `    <changefreq>${p.changefreq}</changefreq>`,
    `    <priority>${p.priority}</priority>`,
    '  </url>',
  ].join('\n')).join('\n');
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemap.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
      .replace('www.sitemap.org', 'www.sitemaps.org'));
};

/**
 * The structured description of the product, for the home page only. It says what the software is;
 * it claims no rating, no review and no price, because inventing those is what makes structured
 * data worthless.
 */
const jsonLd = (origin, page) => {
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization',
    name: SITE_NAME, url: origin,
    description: PUBLIC_PAGES[0].description,
  };
  if (page.path !== '/') {
    return JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebPage',
      name: page.title, description: page.description,
      url: origin + page.path, isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: origin },
    });
  }
  return JSON.stringify([org, {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication',
    name: SITE_NAME, applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web browser', url: origin,
    description: PUBLIC_PAGES[0].description,
  }]);
};

/** The built index.html, read once and reused. */
let shell = null;
const shellHtml = () => {
  if (shell !== null) return shell;
  const file = path.join(__dirname, '..', '..', 'frontend', 'dist', 'index.html');
  shell = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  return shell;
};

/**
 * Serve a public page with its own words in the head.
 *
 * The application still renders in the browser exactly as before; what changes is that the HTML a
 * crawler or a chat preview reads first now describes the page it is on. Returns false when the
 * address is not a public page, so the caller can fall through to the ordinary shell.
 */
exports.renderPublicPage = (req, res) => {
  const page = byPath(req.path);
  if (!page) return false;
  const html = shellHtml();
  if (!html) return false;

  const origin = originOf(req);
  const url = origin + page.path;
  const head = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(page.title)}">`,
    `<meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">`,
    `<script type="application/ld+json">${jsonLd(origin, page)}</script>`,
  ].join('\n    ');

  // A crawler that runs no JavaScript still gets the words. The application replaces this the
  // moment it mounts, so nobody ever sees both.
  const noscript = [
    `<h1>${esc(page.h1 || page.title)}</h1>`,
    `<p>${esc(page.description)}</p>`,
    ...(page.body || []).map((b) => `<p>${esc(b)}</p>`),
    '<nav><ul>',
    ...PUBLIC_PAGES.filter((p) => p.path !== page.path).map((p) => `<li><a href="${esc(p.path)}">${esc(p.h1 || p.title)}</a></li>`),
    '</ul></nav>',
  ].join('\n      ');

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace('</head>', `    ${head}\n  </head>`);
  out = out.replace(/(<div id="root"[^>]*>)/i, `$1\n      <div id="seo-fallback">\n      ${noscript}\n      </div>`);
  if (!/seo-fallback/.test(out)) out = out.replace('</body>', `<div id="seo-fallback" hidden>${noscript}</div></body>`);

  res.set('Cache-Control', 'public, max-age=300').type('html').send(out);
  return true;
};

/** Tell a crawler plainly that a private address is not for it, rather than leaving it to robots.txt alone. */
exports.indexingHeaders = (req, res, next) => {
  if (isPrivate(req.path)) res.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
};

exports.isPublicPage = (p) => !!byPath(p);
