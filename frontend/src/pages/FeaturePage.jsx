// A public page about one part of the product (M09).
//
// The words come from the server's own list — the same list that builds robots.txt, the sitemap and
// the description a crawler reads — so a page cannot say one thing while the sitemap advertises
// another. It also means a claim is written once, in a file that says plainly that it must not
// promise anything the software does not do.

import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import apiClient from '../utils/apiClient';

export default function FeaturePage() {
  const { pathname } = useLocation();
  const [pages, setPages] = useState(null);

  useEffect(() => {
    apiClient.get('/public/pages')
      .then((r) => setPages(r.data.pages || []))
      .catch(() => setPages([]));
  }, []);

  // The server already put this page's words in the document head and a copy in the page for
  // anything that runs no JavaScript. Once the app has mounted that copy is redundant.
  useEffect(() => {
    const fallback = document.getElementById('seo-fallback');
    if (fallback) fallback.remove();
  }, []);

  const page = (pages || []).find((p) => p.path === pathname);

  useEffect(() => { if (page) document.title = page.title; }, [page]);

  if (pages === null) {
    return <div className="mx-auto max-w-3xl px-5 py-16 text-sm text-[#5b6b7b]">Loading…</div>;
  }

  if (!page) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="text-2xl font-black text-[#1b2837]">That page is not here</h1>
        <p className="mt-2 text-sm text-[#5b6b7b]">The address you followed does not match a page on this site.</p>
        <Link to="/" className="mt-5 inline-block rounded-xl bg-[#2a5cac] px-4 py-2 text-sm font-bold text-white">Go to the home page</Link>
      </div>
    );
  }

  const others = (pages || []).filter((p) => p.path.startsWith('/features/') && p.path !== page.path);

  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2a5cac] hover:underline">
        <ArrowLeft className="h-4 w-4" /> Aulensia
      </Link>

      <h1 className="mt-6 text-3xl font-black leading-tight text-[#1b2837]">{page.h1 || page.title}</h1>
      <p className="mt-3 text-base text-[#3b4a5c]">{page.description}</p>

      {!!(page.body || []).length && (
        <div className="mt-8 space-y-4">
          {page.body.map((para, i) => (
            <p key={i} className="text-[15px] leading-relaxed text-[#3b4a5c]">{para}</p>
          ))}
        </div>
      )}

      {!!others.length && (
        <nav aria-label="Other parts of Aulensia" className="mt-12 border-t border-[#e3e7e7] pt-6">
          <h2 className="text-sm font-black uppercase tracking-wide text-[#5b6b7b]">Also in Aulensia</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {others.map((p) => (
              <li key={p.path}>
                <Link to={p.path} className="block rounded-xl border border-[#e3e7e7] px-4 py-3 text-sm font-bold text-[#1b2837] hover:border-[#2a5cac]">
                  {p.h1 || p.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </main>
  );
}
