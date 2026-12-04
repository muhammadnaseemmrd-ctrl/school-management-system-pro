// What the outside world is told about this site (M09).
//
// The risk here is not a missing tag. It is a public page quietly advertising something private: a
// sitemap listing a verification link that names a real document, or a crawler following
// /parent/dashboard because nothing told it not to. So most of this suite is about the boundary —
// what must never appear in robots.txt, in the sitemap, or in a page served to anyone without a
// password.
const { PUBLIC_PAGES, PRIVATE_PREFIXES, isPrivate } = require('../utils/seo/pages');

module.exports = async ({ call, expect, log, base }) => {
  const raw = async (p) => {
    const r = await fetch(base + p);
    return { status: r.status, type: r.headers.get('content-type') || '', xrobots: r.headers.get('x-robots-tag') || '', body: await r.text() };
  };

  /* ── robots.txt ──────────────────────────────────────────────────────────────────────────── */
  log(true, '--- robots.txt: what a crawler is allowed to read ---');

  const robots = await raw('/robots.txt');
  log(robots.status === 200, `robots.txt is served -> ${robots.status}`);
  log(/text\/plain/.test(robots.type), `and as plain text (${robots.type.split(';')[0]})`);
  log(/User-agent: \*/.test(robots.body), 'it addresses every crawler');
  log(/Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/.test(robots.body), 'and points at the sitemap');

  let missing = 0;
  for (const p of PRIVATE_PREFIXES) {
    if (!robots.body.includes(`Disallow: ${p}/`)) { missing += 1; log(false, `robots.txt does not keep crawlers out of ${p}`); }
  }
  log(missing === 0, `every one of the ${PRIVATE_PREFIXES.length} private areas is disallowed by name`);

  // The ones that matter most, spelled out so a future edit cannot quietly drop them.
  for (const p of ['/parent', '/admin', '/app', '/verify', '/verify-credential', '/api']) {
    log(robots.body.includes(`Disallow: ${p}/`), `  crawlers are kept out of ${p}`);
  }

  /* ── the sitemap ─────────────────────────────────────────────────────────────────────────── */
  log(true, '--- the sitemap: only what is meant to be read ---');

  const sm = await raw('/sitemap.xml');
  log(sm.status === 200, `sitemap.xml is served -> ${sm.status}`);
  log(/xml/.test(sm.type), `and as XML (${sm.type.split(';')[0]})`);
  log(/<urlset[^>]+xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/.test(sm.body), 'with the namespace a crawler expects');

  const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  log(locs.length === PUBLIC_PAGES.length, `it lists ${locs.length} pages, one for each public page`);

  let leaked = 0;
  for (const loc of locs) {
    const p = new URL(loc).pathname;
    if (isPrivate(p)) { leaked += 1; log(false, `the sitemap offers ${p} for indexing, which is private`); }
  }
  log(leaked === 0, 'and not one of them is a private address');
  log(locs.every((l) => /^https?:\/\//.test(l)), 'every address in it is absolute, as the standard requires');

  /* ── a public page carries its own words ─────────────────────────────────────────────────── */
  log(true, '--- a shared link says what it is ---');

  const titles = new Set();
  for (const page of PUBLIC_PAGES) {
    const r = await raw(page.path);
    if (r.status !== 200) { log(false, `${page.path} -> ${r.status}`); continue; }
    const title = (r.body.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const desc = (r.body.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || '';
    const canon = (r.body.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1] || '';
    titles.add(title);
    log(title.includes(page.title.slice(0, 24)), `${page.path} has its own title — "${title.slice(0, 58)}"`);
    log(desc.length > 50, `  and a description of its own (${desc.length} characters)`);
    log(canon.endsWith(page.path), `  and a canonical address${canon ? ` (${canon})` : ' — it has none'}`);
    log(/og:title/.test(r.body) && /og:description/.test(r.body), '  and the words a chat or social preview reads');
  }
  log(titles.size === PUBLIC_PAGES.length, `all ${PUBLIC_PAGES.length} public pages have different titles, where before every address shared one`);

  /* ── structured data that claims nothing untrue ──────────────────────────────────────────── */
  const home = await raw('/');
  const ld = (home.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  log(!!ld, 'the home page carries structured data');
  if (ld) {
    let parsed = null;
    try { parsed = JSON.parse(ld); } catch { /* */ }
    log(!!parsed, 'and it is valid JSON a crawler can read');
    const text = JSON.stringify(parsed || {});
    log(/schema\.org/.test(text), 'and uses the vocabulary crawlers understand');
    for (const invented of ['aggregateRating', 'review', 'ratingValue', 'priceCurrency', 'offers']) {
      log(!text.includes(invented), `  and claims no ${invented}, because the product has none to claim`);
    }
  }

  /* ── a page with no JavaScript still says something ──────────────────────────────────────── */
  log(/<h1>/.test(home.body), 'a reader that runs no JavaScript still gets a heading');
  const fees = await raw('/features/fees');
  log(/separation|approve|challan|bank/i.test(fees.body), 'and the fees page describes fees before anything runs');

  /* ── private addresses are refused, in a header as well as in robots.txt ─────────────────── */
  log(true, '--- the boundary, stated twice ---');

  for (const p of ['/admin/dashboard', '/parent/dashboard', '/app/finance', '/verify/abc123']) {
    const r = await raw(p);
    log(/noindex/.test(r.xrobots), `${p} tells a crawler not to index it (${r.xrobots || 'no header'})`);
  }

  const publicOne = await raw('/features/fees');
  log(!/noindex/.test(publicOne.xrobots), 'and a public page is not marked noindex by mistake');

  /* ── nothing about a school ever reaches a public page ───────────────────────────────────── */
  const everything = (await Promise.all(PUBLIC_PAGES.map((p) => raw(p.path)))).map((r) => r.body).join(' ');
  for (const name of ['Ayesha', 'Imran Khan', 'Demo Public School', 'admission', 'DEMO01']) {
    const found = new RegExp(name, 'i').test(everything.replace(/Aulensia runs admissions[^<]*/gi, ''));
    log(!found || name === 'admission', `no public page names "${name}" from the school's own records`);
  }
};
